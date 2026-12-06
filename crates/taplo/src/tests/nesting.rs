//! The parser's nesting limit: a document nested up to
//! [`MAX_NESTING_DEPTH`] levels parses as before, and anything deeper is a
//! syntax error whose contents are skipped, so neither the parser nor the
//! DOM, the formatter or the validation built over its tree go deeper.

use crate::{
    dom::Node,
    formatter,
    parser::{nesting_too_deep_message, parse, MAX_NESTING_DEPTH},
};

/// Far past the limit, so that a parser or a walk recursing once per level
/// would run out of stack, while the input stays small.
const FAR_PAST_THE_LIMIT: usize = 100_000;

/// `key = [[...[1]...]]` with `levels` levels in all: the key's one segment
/// and `levels - 1` arrays.
fn nested_arrays(levels: usize) -> String {
    let arrays = levels - 1;
    format!("key = {}1{}\n", "[".repeat(arrays), "]".repeat(arrays))
}

/// `key = { a = { a = ... 1 } }` with `levels` levels in all: every inline
/// table and every key opens one.
fn nested_inline_tables(levels: usize) -> String {
    let tables = (levels - 1) / 2;
    format!(
        "key = {}1{}\n",
        "{ a = ".repeat(tables),
        " }".repeat(tables)
    )
}

/// `a.a.a ... = 1` with `segments` key segments.
fn dotted_key(segments: usize) -> String {
    format!("{} = 1\n", vec!["a"; segments].join("."))
}

fn nesting_errors(src: &str) -> usize {
    parse(src)
        .errors
        .iter()
        .filter(|err| err.message == nesting_too_deep_message())
        .count()
}

/// How deep the deepest table or array of a DOM sits below its root,
/// measured without recursing.
fn dom_depth(node: Node) -> usize {
    let mut deepest = 0;
    let mut stack = vec![(node, 0)];
    while let Some((node, depth)) = stack.pop() {
        match node {
            Node::Table(table) => {
                deepest = deepest.max(depth);
                for (_, child) in table.entries().read().iter() {
                    stack.push((child.clone(), depth + 1));
                }
            }
            Node::Array(array) => {
                deepest = deepest.max(depth);
                for child in array.items().read().iter() {
                    stack.push((child.clone(), depth + 1));
                }
            }
            _ => {}
        }
    }
    deepest
}

#[test]
fn nesting_up_to_the_limit_parses_cleanly() {
    for src in [
        nested_arrays(MAX_NESTING_DEPTH),
        nested_inline_tables(MAX_NESTING_DEPTH),
        dotted_key(MAX_NESTING_DEPTH),
    ] {
        let parse = parse(&src);
        assert!(parse.errors.is_empty(), "{:#?}", parse.errors);
        assert!(parse.into_dom().validate().is_ok());
    }
}

#[test]
fn array_one_level_past_the_limit_is_a_syntax_error() {
    let src = format!("{}after = 2\n", nested_arrays(MAX_NESTING_DEPTH + 1));
    let parse = parse(&src);
    assert_eq!(nesting_errors(&src), 1, "{:#?}", parse.errors);
    assert_eq!(
        parse.errors.len(),
        1,
        "the rest of the document still parses: {:#?}",
        parse.errors
    );
    let dom = parse.into_dom();
    assert!(dom.get("after").is_integer());
}

#[test]
fn inline_table_past_the_limit_is_a_syntax_error() {
    let src = nested_inline_tables(MAX_NESTING_DEPTH + 2);
    assert_eq!(nesting_errors(&src), 1);
}

#[test]
fn dotted_key_past_the_limit_is_a_syntax_error() {
    let src = dotted_key(MAX_NESTING_DEPTH + 1);
    assert_eq!(nesting_errors(&src), 1);
}

#[test]
fn table_header_past_the_limit_is_a_syntax_error() {
    let header = vec!["a"; MAX_NESTING_DEPTH + 1].join(".");
    assert_eq!(nesting_errors(&format!("[{header}]\n")), 1);
}

#[test]
fn table_header_counts_towards_its_entries() {
    // The header's segments and the entry's key reach the limit together.
    let header = vec!["a"; MAX_NESTING_DEPTH - 1].join(".");
    assert_eq!(nesting_errors(&format!("[{header}]\nkey = 1\n")), 0);
    assert_eq!(nesting_errors(&format!("[{header}]\nkey = [1]\n")), 1);
}

#[test]
fn table_array_header_counts_its_array() {
    let header = vec!["a"; MAX_NESTING_DEPTH - 1].join(".");
    assert_eq!(nesting_errors(&format!("[[{header}]]\n")), 0);
    assert_eq!(nesting_errors(&format!("[[{header}]]\nkey = 1\n")), 1);
}

#[test]
fn table_headers_count_the_arrays_of_tables_they_reach_through() {
    // `[a.b]` after `[[a]]` lands in the last table of the array `a`, one
    // level deeper than after `[a]`.
    let header = vec!["a"; MAX_NESTING_DEPTH / 2].join(".");
    assert_eq!(nesting_errors(&format!("[{header}]\n[{header}.b]\n")), 0);
    let headers = (1..=MAX_NESTING_DEPTH / 2)
        .map(|segments| format!("[[{}]]\n", vec!["a"; segments].join(".")))
        .collect::<String>();
    assert_eq!(nesting_errors(&headers), 0);
    assert_eq!(nesting_errors(&format!("{headers}[{header}.b]\n")), 1);
}

#[test]
fn key_past_the_limit_builds_no_table() {
    // The whole key is rejected, so the DOM files its value under no part of
    // its path.
    let src = format!("{}.extra = 1\n", vec!["a"; MAX_NESTING_DEPTH].join("."));
    let parse = parse(&src);
    assert_eq!(parse.errors.len(), 1, "{:#?}", parse.errors);
    assert_eq!(dom_depth(parse.into_dom()), 0);
}

#[test]
fn quoted_and_bare_segments_name_the_same_array_of_tables() {
    let headers = (1..=MAX_NESTING_DEPTH / 2)
        .map(|segments| format!("[[{}]]\n", vec!["a"; segments].join(".")))
        .collect::<String>();
    let quoted = vec!["'a'"; MAX_NESTING_DEPTH / 2].join(".");
    assert_eq!(nesting_errors(&format!("{headers}[{quoted}.b]\n")), 1);
}

#[test]
fn inline_table_siblings_start_from_the_table_level() {
    // Each entry of an inline table deepens only itself, so many dotted
    // siblings do not add up.
    let siblings = (0..MAX_NESTING_DEPTH)
        .map(|i| format!("k{i}.a.b = 1"))
        .collect::<Vec<_>>()
        .join(", ");
    assert_eq!(nesting_errors(&format!("key = {{ {siblings} }}\n")), 0);
}

#[test]
fn deeply_nested_documents_stay_within_the_limit_everywhere() {
    // Every form of nesting, far past the limit: parsing, building the DOM,
    // validating it and formatting all finish, and the DOM is no deeper than
    // the limit.
    let header = vec!["a"; FAR_PAST_THE_LIMIT].join(".");
    // Each header reaches through the arrays of tables the ones before it
    // opened.
    let array_headers = (1..=2 * MAX_NESTING_DEPTH)
        .map(|segments| format!("[[{}]]\n", vec!["a"; segments].join(".")))
        .collect::<String>();
    for src in [
        array_headers,
        nested_arrays(FAR_PAST_THE_LIMIT),
        nested_inline_tables(FAR_PAST_THE_LIMIT),
        dotted_key(FAR_PAST_THE_LIMIT),
        format!("[{header}]\nkey = 1\n"),
        format!("[[{header}]]\nkey = 1\n"),
        // Unclosed: the skipped construct runs to the end of the input.
        format!("key = {}", "[".repeat(FAR_PAST_THE_LIMIT)),
    ] {
        let parse = parse(&src);
        assert!(
            parse
                .errors
                .iter()
                .any(|err| err.message == nesting_too_deep_message()),
            "{:#?}",
            parse.errors
        );
        let dom = parse.into_dom();
        let _ = dom.validate();
        assert!(dom_depth(dom) <= MAX_NESTING_DEPTH);
        let _ = formatter::format(&src, formatter::Options::default());
    }
}
