import GameClient from "./GameClient";

export default function GamePage({
  params,
  searchParams,
}: {
  params: { sessionId: string };
  searchParams: { seat?: string };
}) {
  const seat = parseInt(searchParams.seat ?? "0", 10);
  return <GameClient sessionId={params.sessionId} humanSeat={seat} />;
}
