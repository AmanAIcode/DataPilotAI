"""Regression checks that run without user data or a database."""
import pytest
from cryptography.fernet import Fernet
from pydantic import ValidationError

import factor
from hub import Board, Label


def test_authenticator_replay(monkeypatch):
    key = b"12345678901234567890"
    cipher = Fernet(Fernet.generate_key())
    secret = cipher.encrypt(key)
    monkeypatch.setattr(factor, "cipher", lambda: cipher)
    monkeypatch.setattr(factor.time, "time", lambda: 59)
    assert factor.verify(secret, "287082", None) == 1
    assert factor.verify(secret, "287082", 1) is None
    assert factor.verify(secret, "000000", None) is None


def test_invalid_dashboard_values():
    chart = dict(title="Sales", page=1, style="Bar", values=[["North", float("inf")]])
    with pytest.raises(ValidationError):
        Board(name="Sales",theme="Ocean",charts=[chart])
    chart["values"] = [["North",1]]*21
    with pytest.raises(ValidationError):
        Board(name="Sales",theme="Ocean",charts=[chart])


def test_reserved_sections():
    with pytest.raises(ValidationError):
        Label(source="course")
