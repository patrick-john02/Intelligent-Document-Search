from hashlib import sha256
import json
from pathlib import Path

import pytest


GATE_SOURCE = Path(__file__).with_name("security_gate.py")
BASE_ID = "test_example.py::test_required"
DB_VARIABLES = ("TEST_DATABASE_URL", "TEST_MCP_DATABASE_URL")


@pytest.fixture
def run_gate(pytester, monkeypatch):
    for variable in (
        *DB_VARIABLES, "REQUIRE_SECURITY_DB_TESTS", "SECURITY_GATE_REPORT",
        "SECURITY_INVENTORY_PATH", "PYTEST_ADDOPTS", "PYTEST_PLUGINS",
    ):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("PYTEST_DISABLE_PLUGIN_AUTOLOAD", "1")
    pytester.makepyfile(security_gate=GATE_SOURCE.read_text(encoding="utf-8"))

    def run(source, *flags, required=True, missing=None, nodeid=BASE_ID, minimum=1):
        if required:
            monkeypatch.setenv("REQUIRE_SECURITY_DB_TESTS", "1")
            for variable in DB_VARIABLES:
                if variable != missing:
                    monkeypatch.setenv(variable, "synthetic-not-a-database-connection")
        path = pytester.path / "synthetic_inventory.toml"
        path.write_text(
            f'[[tests]]\nid = "{nodeid}"\nkind = "db"\ncovers = ["D25"]\nmin_cases = {minimum}\n',
            encoding="utf-8",
        )
        report_path = pytester.path / "reports" / "gate.json"
        monkeypatch.setenv("SECURITY_INVENTORY_PATH", str(path))
        monkeypatch.setenv("SECURITY_GATE_REPORT", str(report_path))
        pytester.makepyfile(test_example=source)
        result = pytester.runpytest_subprocess("-p", "security_gate", "--strict-markers", *flags)
        report = json.loads(report_path.read_text(encoding="utf-8"))
        assert report["inventory_sha256"] == sha256(path.read_bytes()).hexdigest()
        return result, report

    return run


@pytest.mark.parametrize("missing", DB_VARIABLES)
def test_missing_database_stops_before_collection(run_gate, missing):
    result, report = run_gate('raise AssertionError("collection should not start")', missing=missing)
    assert result.ret == pytest.ExitCode.USAGE_ERROR
    assert missing in result.stdout.str() or missing in result.stderr.str()
    assert report["status"] == "fail"
    assert any(missing in violation for violation in report["violations"])
    assert report["entries"] == [{"id": BASE_ID, "executed": 0, "passed": 0, "skipped": 0, "deselected": 0}]


@pytest.mark.parametrize("phase", ["setup", "call"])
def test_mandatory_skip_fails(run_gate, phase):
    if phase == "setup":
        source = """
            import pytest
            @pytest.fixture
            def database():
                pytest.skip("synthetic setup skip")
            def test_required(database):
                pass
        """
    else:
        source = """
            import pytest
            def test_required():
                pytest.skip("synthetic call skip")
        """
    result, report = run_gate(source)
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert report["status"] == "fail"
    assert report["entries"][0]["skipped"] == 1
    assert report["entries"][0]["executed"] == int(phase == "call")
    assert any("Mandatory test skipped" in violation for violation in report["violations"])


@pytest.mark.parametrize("nodeid", ["test_missing.py::test_required", "test_example.py::test_renamed"])
def test_missing_inventory_function_fails(run_gate, nodeid):
    result, report = run_gate("def test_required(): pass", nodeid=nodeid)
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert report["status"] == "fail"
    assert any(f"not collected: {nodeid}" in violation for violation in report["violations"])


@pytest.mark.parametrize("flags", [
    ("-k", "optional"), ("-m", "not security_db"), ("--deselect", BASE_ID),
])
def test_deselection_fails(run_gate, flags):
    result, report = run_gate("""
        import pytest
        @pytest.mark.security_db
        def test_required():
            pass
        def test_optional():
            pass
    """, *flags)
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert report["entries"][0]["deselected"] == 1
    assert any("was deselected" in violation for violation in report["violations"])


def test_fewer_cases_than_inventory_fails(run_gate):
    result, report = run_gate("""
        import pytest
        @pytest.mark.parametrize("case", [1])
        def test_required(case):
            pass
    """, minimum=2)
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert report["entries"][0]["executed"] == 1
    assert any("minimum is 2" in violation for violation in report["violations"])


@pytest.mark.parametrize("assertion", ["assert False", "assert True"])
def test_xfail_and_xpass_fail(run_gate, assertion):
    result, report = run_gate(
        f"import pytest\n@pytest.mark.xfail\ndef test_required():\n    {assertion}\n"
    )
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert any("xfail or xpass" in violation for violation in report["violations"])


def test_marked_test_missing_from_inventory_fails(run_gate):
    result, report = run_gate("""
        import pytest
        def test_required():
            pass
        @pytest.mark.security_db
        def test_untracked():
            pass
    """)
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert any("missing from inventory: test_example.py::test_untracked" in violation
               for violation in report["violations"])


def test_optional_skip_is_reported_and_allowed(run_gate):
    result, report = run_gate("""
        import pytest
        def test_required():
            pass
        def test_optional():
            pytest.skip("optional")
    """)
    assert result.ret == pytest.ExitCode.OK
    assert report["status"] == "pass"
    assert report["violations"] == []
    assert report["optional_skips"] == ["test_example.py::test_optional"]
    assert report["entries"] == [{"id": BASE_ID, "executed": 1, "passed": 1, "skipped": 0, "deselected": 0}]


def test_local_database_skip_is_allowed(run_gate):
    result, report = run_gate("""
        import pytest
        @pytest.mark.security_db
        def test_required():
            pytest.skip("no local database")
    """, required=False)
    assert result.ret == pytest.ExitCode.OK
    assert report["status"] == "pass"
    assert report["entries"][0]["skipped"] == 1


def test_report_records_ordinary_failure(run_gate):
    result, report = run_gate("def test_required(): assert False")
    assert result.ret == pytest.ExitCode.TESTS_FAILED
    assert report["status"] == "fail"
    assert report["entries"][0]["executed"] == 1
    assert report["entries"][0]["passed"] == 0
