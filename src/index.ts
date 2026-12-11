export { Room } from "./room";

export default {
  fetch(request, env) {
    let url = new URL(request.url);

    if (url.pathname.startsWith("/room/")) {
      let code = url.pathname.split("/")[2];
      let room = env.ROOMS.getByName(code);

      return room.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
};
