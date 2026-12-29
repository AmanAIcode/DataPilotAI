import pytest
from pydantic import ValidationError
import tutor


def test_topic_and_history(monkeypatch):
    captured=[]
    monkeypatch.setattr(tutor,"complete",lambda prompt: captured.append(prompt) or "Try a LEFT JOIN.")
    data=tutor.LessonQuestion(subject="SQL",topic="Joins",language="Hinglish",
        question="Missing rows kaise dikhenge?",recent=[dict(question="Match two tables",answer="Use JOIN")])
    assert tutor.ask_tutor(data)["answer"]=="Try a LEFT JOIN."
    assert all(word in captured[0] for word in ("Missing rows","Joins","Match two tables","Hinglish"))


def test_tutor_bounds():
    data=dict(subject="Excel",topic="SUM",language="Hindi",question="समझाइए")
    for bad in [dict(question=" "),dict(topic=""),dict(subject="Other"),dict(question="q"*1501),
                dict(recent=[{"question":"a","answer":"b"}]*4)]:
        with pytest.raises(ValidationError):
            tutor.LessonQuestion(**(data|bad))
