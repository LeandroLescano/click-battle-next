import {modernRoomPath, isRoomKey} from "lib/game/invitation";

import {temporaryRedirect} from "../../redirect";

export async function GET(
  request: Request,
  {params}: {params: Promise<{roomGame: string}>}
) {
  const {roomGame} = await params;
  if (!isRoomKey(roomGame))
    return new Response(null, {
      status: 404,
      headers: {
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex"
      }
    });
  // Fragments from newer invitations are preserved by the browser. Migrate
  // credentials on older links into a fragment before the second request.
  return temporaryRedirect(modernRoomPath(roomGame, new URL(request.url)));
}
