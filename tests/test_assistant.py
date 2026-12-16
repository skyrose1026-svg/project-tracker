import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo

from server import server, usage, gemini
from server.validation import payload, suggestions


class Assistant(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(usage, "DB", Path(tmp.name)/"usage.sqlite"))
        self.enterContext(patch.dict(os.environ, {
            "AI_ENABLED":"1", "AI_FREE_TIER_CONFIRMED":"1", "AI_FREE_RPM":"1",
            "AI_FREE_TPM":"10000", "AI_FREE_RPD":"20", "GEMINI_API_KEY":"fake-test-value"
        }, clear=True))
        self.start = datetime(2026,3,8,0,0,tzinfo=ZoneInfo("America/Los_Angeles"))
        self.period = usage.usage(now=self.start)["reset"]

    def test_atomic_limit_and_reminders(self):
        for i in range(10):
            when = self.start + timedelta(minutes=i)
            with ThreadPoolExecutor(5) as pool:
                results = list(pool.map(lambda _: usage.usage("reserve",when,self.period)["accepted"],range(5)))
            self.assertEqual(sum(results),1)
            self.assertEqual(usage.usage("reminders",when)["reminders"],{7:[75],8:[90],9:[100]}.get(i,[]))
            self.assertFalse(usage.usage("reminders",when)["reminders"])
        self.assertFalse(usage.usage("reserve",self.start+timedelta(hours=1),self.period)["accepted"])
        self.assertEqual(self.period-self.start.timestamp(),23*3600)
        self.assertEqual(usage.usage(now=self.start+timedelta(days=1))["used"],0)

    def test_config_and_provider_caps(self):
        os.environ["AI_FREE_RPD"]="2"
        self.assertEqual(usage.usage(now=self.start)["limit"],2)
        os.environ["AI_FREE_TPD"]="8192"
        self.assertEqual(usage.usage(now=self.start)["limit"],1)
        for k in ("GEMINI_API_KEY","AI_FREE_TIER_CONFIRMED","AI_ENABLED","AI_FREE_RPM","AI_FREE_TPM"):
            with patch.dict(os.environ,{k:"0" if k!="GEMINI_API_KEY" else ""}):
                self.assertFalse(usage.usage("reserve",self.start,self.period)["accepted"])

    def test_filters_and_confirmation(self):
        for fields in ({"note":"private"},{"history":"private"},{"name":"x"*3001}):
            with self.assertRaises(ValueError):
                payload("next",fields)
        with self.assertRaises(ValueError):
            suggestions("plan",'[{"name":"a","status":"Completed"}]')
        data={"action":"summary","fields":{"name":"example"},"confirmed":"changed"}
        with self.assertRaises(ValueError):
            server.request(data)
        data["confirmed"]=payload("summary",data["fields"]).decode()
        data["period"]=usage.usage()["reset"]
        with patch.object(server,"generate",return_value=({"error":"limited"},"daily")) as gen:
            server.request(data)
            server.request(data)
            gen.assert_called_once()
        self.assertEqual(usage.usage()["state"],"Limit reached")

    def test_unknown_block_persists(self):
        usage.usage("reserve", self.start, self.period)
        usage.usage("unknown", self.start, self.period)
        self.assertEqual(usage.usage("verified-reset", self.start)["state"],"Limit reached")
        tomorrow = self.start + timedelta(days=1)
        self.assertEqual(usage.usage(now=tomorrow)["state"],"Limit reached")
        self.assertEqual(usage.usage("verified-reset",tomorrow)["state"],"Ready")

    def test_structured_plan(self):
        draft = dict(name="Example", description="", tasks=["Step"], priority="Low",
                     target="", milestones=[dict(title="First draft", target="2028-02-29")])
        self.assertEqual(suggestions("plan", json.dumps([draft])), [draft])
        draft["milestones"][0]["target"] = "2027-02-29"
        with self.assertRaises(ValueError):
            suggestions("plan", json.dumps([draft]))

    def test_task_details(self):
        self.assertIn(b"Test", payload("taskDetails", {"title":"Test"}))
        with self.assertRaises(ValueError):
            payload("taskDetails", {"title":"Test","description":"private"})
        proposal = dict(description="Do this", priority="Medium", target="", group="Build")
        self.assertEqual(suggestions("taskDetails", json.dumps(proposal)),proposal)
        proposal["priority"] = "Invalid"
        with self.assertRaises(ValueError):
            suggestions("taskDetails", json.dumps(proposal))

    def test_goal_plan(self):
        fields = {"description":"Build a page","criteria":"Usable on mobile"}
        self.assertIn(b"Usable on mobile", payload("goalPlan", fields))
        for extra in ("name", "goal", "notes", "status", "plan"):
            with self.assertRaises(ValueError):
                payload("goalPlan", {**fields,extra:"unrelated"})
        draft = [{"title":"Test","instructions":"Check on a phone","result":"Fits","target":""}]
        self.assertEqual(suggestions("goalPlan", json.dumps(draft)), draft)
        draft[0]["target"] = "2027-02-29"
        with self.assertRaises(ValueError):
            suggestions("goalPlan", json.dumps(draft))

    def test_provider_errors(self):
        with patch("http.client.HTTPSConnection") as client:
            conn=client.return_value
            response=conn.getresponse.return_value
            response.status=429
            response.read.return_value=b'{}'
            self.assertEqual(gemini.generate("summary",b'{}')[1],"unknown")
            response.status=200
            response.read.return_value=json.dumps({"candidates":[{"finishReason":"STOP",
                "content":{"parts":[{"text":'{"text":"hello"}'}]}}]}).encode()
            self.assertEqual(gemini.generate("summary",b'{}')[0]["result"]["text"],"hello")
            conn.request.side_effect=TimeoutError()
            self.assertIn("error",gemini.generate("summary",b'{}')[0])
            self.assertEqual(conn.request.call_count,3)
