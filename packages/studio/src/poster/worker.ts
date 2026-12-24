import { parse, run } from "@aldente-example/poster";
import { message } from "../shared/message.js";

self.onmessage = (event: MessageEvent<unknown>) => {
  try {
    self.postMessage({ results: run(parse(event.data)) });
  } catch (error) {
    self.postMessage({ error: message(error) });
  }
};
