import type {Metadata} from "next";
import {notFound} from "next/navigation";

import {parseRoomPathSegment} from "lib/game/invitation";
import {createRouteMetadata} from "lib/seo/metadata";

import RoomGameClientPage from "./page-client";

type RoomParams = {params: Promise<{gameID: string}>};

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("gameRoom");
}

export default async function RoomGame({params}: RoomParams) {
  const gameID = parseRoomPathSegment((await params).gameID);
  if (!gameID) notFound();
  return <RoomGameClientPage gameID={gameID} key={gameID} />;
}
