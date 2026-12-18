import { handleInbox } from "./inbox.js";
import video from "../scripts/intro-ranges.js";

export default {
  fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === "/api/messages" || path === "/api/notifications") {
      return handleInbox(request, env, PROJECT_NAMES);
    }
    return video.fetch(request, env, ctx);
  },
};
