import test from "node:test";
import assert from "node:assert/strict";
import { classifyPage } from "../src/browser.mjs";
test("404 API notice in an HTML comment is not a user challenge", () => {
  assert.equal(
    classifyPage({
      url: "https://www.amazon.com/dp/B0HHHG6KQY",
      status: 404,
      html: "<!-- To discuss automated access to Amazon data please contact API support. --><title>Page Not Found</title>",
    }),
    "http_error",
  );
});
test("real CAPTCHA form and visible access block remain challenges", () => {
  for (const html of [
    '<form action="/errors/validateCaptcha"><input name="captchacharacters"></form>',
    "<p>Automated access is restricted</p>",
  ])
    assert.equal(
      classifyPage({ url: "https://www.amazon.com/", status: 503, html }),
      "challenge",
    );
});

import {applyRecordedStatusCorrection} from '../src/analysis.mjs';
test('historical false challenges can become HTTP errors, never successful captures',()=>{
 const timeout={status:'partial',data:null};
 assert.equal(applyRecordedStatusCorrection(timeout,{capturedStatus:'partial',reclassified:'ok'}).status,'partial');
 assert.equal(applyRecordedStatusCorrection({status:'challenge'},{capturedStatus:'challenge',reclassified:'http_error'}).status,'http_error');
 assert.equal(applyRecordedStatusCorrection({status:'challenge'},{capturedStatus:'challenge',reclassified:'ok'}).status,'challenge');
});
