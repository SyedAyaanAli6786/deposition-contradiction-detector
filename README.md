# Deposition Contradiction Detector

Compares two depositions from the same witness and separates **direct** contradictions, **inferential** contradictions, and **false positives**.

## Run it

```sh
npm start
```

Then open http://localhost:3000. Needs Node 20.19+. The command installs, builds and starts the app.

**No API key is needed to see it work**: click *Open the sample case*. It replays a saved Claude response through the real verification, classification and scoring code. To analyse your own transcripts, paste an Anthropic API key into the box in the app. The key is sent with each request and the server never stores it.

## Where things are

| | |
|---|---|
| `server/model.ts` | The prompt and schema. Claude proposes pairs and describes them; it returns no score and no category. |
| `server/engine/verify.ts` | Drops any quote that isn't word for word in the cited answer. |
| `server/engine/classify.ts` | Decides direct / inferential / false positive. |
| `server/engine/confidence.ts` | Every confidence number, as an itemised sum. Weights are at the top. |
| `test/engine.test.ts` | `npm test`, offline. |
