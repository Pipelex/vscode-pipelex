//! PyO3 glue for the `pipelex_tools` extension module.
//!
//! Gated behind the `python` cargo feature. These are thin wrappers: they
//! marshal Python arguments, detach from the interpreter around the pure Rust
//! impls (`Python::detach`, which releases the GIL; FastAPI calls these from a
//! threadpool), and hand the `#[derive(Serialize)]` results back via
//! `pythonize`. All the real work lives in [`crate::format`] /
//! [`crate::lint`] and is unit-tested without a Python interpreter.

use pyo3::exceptions::{PyException, PyValueError};
use pyo3::prelude::*;
use pyo3::types::{PyBool, PyDict};
use serde::Serialize;

use crate::diagnostic::Diagnostic;
use crate::format::{format_mthds_impl, FormatMthdsError};
use crate::lint::lint_mthds_impl;

// ⚠️ PUBLIC PYTHON SURFACE — mirror in `pipelex_tools.pyi` (`OutputTooLargeError`).
// Deliberately not a `ValueError` subclass, so a caller catching `ValueError` for
// a malformed option never mistakes a document too large to format for one.
pyo3::create_exception!(
    pipelex_tools,
    OutputTooLargeError,
    PyException,
    "The formatted document would pass the `max_output_bytes` budget given to \
     `format_mthds`, which stopped building it. `args` is `(message, max_output_bytes)`."
);

// ⚠️ PUBLIC PYTHON SURFACE — serialized into the `lint_mthds` dict; mirror any
// change in `pipelex_tools.pyi` (`LintResult`).
/// The `lint_mthds` return shape: `{ "diagnostics": [Diagnostic] }`.
#[derive(Serialize)]
struct LintOutput {
    diagnostics: Vec<Diagnostic>,
}

/// Convert a single Python option value to the string form the formatter's
/// `update_from_str` expects. Python `bool` stringifies to `"True"`/`"False"`
/// which the Rust parser rejects, so it is mapped to lowercase; everything else
/// (`int`, `str`, `float`) round-trips through `str()`.
fn option_value_to_string(value: &Bound<'_, PyAny>) -> PyResult<String> {
    if let Ok(boolean) = value.cast::<PyBool>() {
        return Ok(if boolean.is_true() {
            "true".to_owned()
        } else {
            "false".to_owned()
        });
    }
    value.str()?.extract()
}

/// Marshal the optional `options` dict into snake_case `(key, value)` string
/// pairs.
fn options_from_dict(options: Option<&Bound<'_, PyDict>>) -> PyResult<Vec<(String, String)>> {
    let dict = match options {
        Some(dict) => dict,
        None => return Ok(Vec::new()),
    };

    let mut pairs = Vec::with_capacity(dict.len());
    for (key, value) in dict.iter() {
        let key: String = key.extract()?;
        pairs.push((key, option_value_to_string(&value)?));
    }
    Ok(pairs)
}

/// Convert a `Serialize` value into a Python object via `pythonize`.
fn to_py<'py, T: Serialize>(py: Python<'py>, value: &T) -> PyResult<Bound<'py, PyAny>> {
    pythonize::pythonize(py, value).map_err(|err| PyValueError::new_err(err.to_string()))
}

// ⚠️ PUBLIC PYTHON SURFACE — keep this signature and its return shape in sync
// with the hand-maintained stub `pipelex_tools.pyi` (`format_mthds`); the stub is
// not compiler-checked against this function.
/// `format_mthds(content, *, options=None, max_output_bytes=None) -> dict`
///
/// Returns `{ "formatted", "changed", "diagnostics" }`. On a syntax error the
/// input is returned unchanged with the blocking diagnostics — it never raises
/// for malformed MTHDS (settled decision #2). It *does* raise `ValueError` for a
/// malformed `options` value (e.g. a non-numeric `column_width`), and
/// `OutputTooLargeError` when the formatted document would pass
/// `max_output_bytes` (no budget when `None`).
#[pyfunction]
#[pyo3(signature = (content, *, options=None, max_output_bytes=None))]
fn format_mthds<'py>(
    py: Python<'py>,
    content: String,
    options: Option<&Bound<'py, PyDict>>,
    max_output_bytes: Option<usize>,
) -> PyResult<Bound<'py, PyAny>> {
    let options = options_from_dict(options)?;
    let outcome = py
        .detach(|| format_mthds_impl(&content, &options, max_output_bytes))
        .map_err(|err| match err {
            FormatMthdsError::OutputTooLarge { max_bytes } => {
                OutputTooLargeError::new_err((err.to_string(), max_bytes))
            }
            FormatMthdsError::InvalidOptions(_) => PyValueError::new_err(err.to_string()),
        })?;
    to_py(py, &outcome)
}

// ⚠️ PUBLIC PYTHON SURFACE — keep this signature and its return shape in sync
// with the hand-maintained stub `pipelex_tools.pyi` (`lint_mthds`); the stub is
// not compiler-checked against this function.
/// `lint_mthds(content, *, source=None) -> dict`
///
/// Returns `{ "diagnostics": [Diagnostic] }` (empty == clean). Validation is
/// fully offline against the embedded MTHDS schema. `source` is an optional
/// logical filename reserved for locator use; today's diagnostics carry no
/// filename, so it is accepted for API symmetry but not yet threaded through.
#[pyfunction]
#[pyo3(signature = (content, *, source=None))]
fn lint_mthds<'py>(
    py: Python<'py>,
    content: String,
    source: Option<String>,
) -> PyResult<Bound<'py, PyAny>> {
    let _ = source;
    let diagnostics = py
        .detach(|| lint_mthds_impl(&content))
        .map_err(|err| PyValueError::new_err(format!("{err:#}")))?;
    to_py(py, &LintOutput { diagnostics })
}

/// The `pipelex_tools` Python module. The function name must match the `[lib]`
/// `name` so PyO3 emits the matching `PyInit_pipelex_tools` symbol.
#[pymodule]
fn pipelex_tools(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(format_mthds, m)?)?;
    m.add_function(wrap_pyfunction!(lint_mthds, m)?)?;
    m.add(
        "OutputTooLargeError",
        m.py().get_type::<OutputTooLargeError>(),
    )?;
    // ⚠️ PUBLIC PYTHON SURFACE — the genuine *runtime* export surface. Only the
    // two functions and the `OutputTooLargeError` exception exist at runtime;
    // the `Diagnostic`/`Range`/`FormatResult`/
    // `LintResult` TypedDicts live only in `pipelex_tools.pyi` for type-checkers
    // and are NOT importable here. Keep this list in sync with the stub's
    // `__all__`; a `tests/test_smoke.py` guard asserts they match.
    m.add(
        "__all__",
        vec!["OutputTooLargeError", "format_mthds", "lint_mthds"],
    )?;
    Ok(())
}
