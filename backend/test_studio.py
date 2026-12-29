import io
import json
import pytest
from openpyxl import load_workbook
from fastapi import HTTPException
import studio

sheet=studio.Sheet(name="Orders",columns=["Name","Amount","Cost"],rows=[["=2+2","50","20"],["001","15","5"]])


def test_xlsx():
    page=load_workbook(io.BytesIO(studio.excel(sheet).body)).active
    assert page['A2'].data_type=='s' and page['A3'].value=='001' and page['B2'].value==50


def test_preview(monkeypatch):
    monkeypatch.setattr(studio,"complete",lambda prompt:json.dumps(dict(action="calculate",name="Profit",left="Amount",right="Cost",op="-")))
    out=studio.preview(studio.Prompt(instruction="profit nikalo",sheet=sheet))
    assert out['sheet'].rows[0][-1]=="30" and len(sheet.columns)==3
    monkeypatch.setattr(studio,"complete",lambda prompt:'{"action":"execute"}')
    with pytest.raises(HTTPException):
        studio.preview(studio.Prompt(instruction="unsupported",sheet=sheet))


def test_export():
    export=studio.Export(table="orders",sheet=sheet)
    script=studio.script(export).body.decode()
    assert 'CREATE TABLE "datapilot_exports"."orders"' in script and "'001'" in script
    with pytest.raises(ValueError):
        studio.Export(table="orders old",sheet=sheet)
    with pytest.raises(ValueError):
        studio.Sheet(name="a",columns=["a","A"],rows=[])
