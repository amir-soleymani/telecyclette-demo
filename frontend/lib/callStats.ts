// Live measurements of the video call, to find out why a call is slow or blurry.
//
// The browser measures every WebRTC call by itself. peer.getStats() returns
// those measurements as a list of "reports", one per topic: the video we
// receive, the video we send, the network route, and so on. Here we pick the
// few numbers we need. A value is null when the browser doesn't provide it.

export type CallStats = {
  // The video we receive from the other person.
  receivedSize: string | null; // for example "1280x720"
  receivedFps: number | null; // pictures per second
  receivedKbps: number | null; // how much video data arrives each second
  lossPercent: number | null; // network packets that never arrived
  jitterMs: number | null; // how unevenly the packets arrive
  bufferMs: number | null; // how long video waits here before it is shown

  // The video we send.
  sentSize: string | null;
  sentFps: number | null;
  sentKbps: number | null;
  limitedBy: string | null; // why the quality was lowered: none, cpu, bandwidth, other

  // The network between the two devices.
  roundTripMs: number | null; // time for a message to go there and back
  route: string | null; // "host > host" means a direct route on the same Wi-Fi
};

// Some numbers are running totals since the call began. To know what is
// happening now, we compare them with the totals from the previous check.
export type Totals = {
  time: number;
  bytesReceived: number;
  packetsReceived: number;
  packetsLost: number;
  bufferDelay: number;
  bufferCount: number;
  bytesSent: number;
};

// The report fields we read. All are optional: browsers differ.
type Report = {
  id: string;
  type: string;
  kind?: string;
  state?: string;
  nominated?: boolean;
  selected?: boolean; // only Firefox has this one
  selectedCandidatePairId?: string;
  frameWidth?: number;
  frameHeight?: number;
  framesPerSecond?: number;
  bytesReceived?: number;
  bytesSent?: number;
  packetsReceived?: number;
  packetsLost?: number;
  jitter?: number;
  jitterBufferDelay?: number;
  jitterBufferEmittedCount?: number;
  qualityLimitationReason?: string;
  currentRoundTripTime?: number;
  localCandidateId?: string;
  remoteCandidateId?: string;
  candidateType?: string;
};

function size(report?: Report): string | null {
  return report?.frameWidth ? `${report.frameWidth}x${report.frameHeight}` : null;
}

// The browser gives times in seconds; milliseconds are easier to read.
function toMs(seconds?: number): number | null {
  return seconds === undefined ? null : Math.round(seconds * 1000);
}

function round(value?: number): number | null {
  return value === undefined ? null : Math.round(value);
}

export async function readCallStats(
  peer: RTCPeerConnection,
  previous: Totals | null,
): Promise<{ stats: CallStats; totals: Totals }> {
  const reports = new Map<string, Report>();
  (await peer.getStats()).forEach((report: Report) => reports.set(report.id, report));
  const all = [...reports.values()];

  const incoming = all.find((r) => r.type === "inbound-rtp" && r.kind === "video");
  const outgoing = all.find((r) => r.type === "outbound-rtp" && r.kind === "video");

  // A "candidate pair" is one possible route between the two devices. Several
  // are tried, and we want the one in use.
  const transport = all.find((r) => r.type === "transport" && r.selectedCandidatePairId);
  const pairs = all.filter((r) => r.type === "candidate-pair" && r.state === "succeeded");
  const pair =
    reports.get(transport?.selectedCandidatePairId ?? "") ??
    pairs.find((r) => r.selected) ??
    pairs.find((r) => r.nominated);
  const localType = reports.get(pair?.localCandidateId ?? "")?.candidateType;
  const remoteType = reports.get(pair?.remoteCandidateId ?? "")?.candidateType;

  const totals: Totals = {
    time: performance.now(),
    bytesReceived: incoming?.bytesReceived ?? 0,
    packetsReceived: incoming?.packetsReceived ?? 0,
    packetsLost: incoming?.packetsLost ?? 0,
    bufferDelay: incoming?.jitterBufferDelay ?? 0,
    bufferCount: incoming?.jitterBufferEmittedCount ?? 0,
    bytesSent: outgoing?.bytesSent ?? 0,
  };

  // What changed since the previous check (nothing to compare the first time).
  let receivedKbps: number | null = null;
  let sentKbps: number | null = null;
  let lossPercent: number | null = null;
  let bufferMs: number | null = null;
  if (previous) {
    const milliseconds = totals.time - previous.time;
    // bytes x 8 = bits, and bits per millisecond = kilobits per second.
    receivedKbps = Math.round(
      ((totals.bytesReceived - previous.bytesReceived) * 8) / milliseconds,
    );
    sentKbps = Math.round(((totals.bytesSent - previous.bytesSent) * 8) / milliseconds);

    // A late packet can first count as lost and then arrive, so never go below 0.
    const lost = Math.max(0, totals.packetsLost - previous.packetsLost);
    const expected = lost + totals.packetsReceived - previous.packetsReceived;
    if (expected > 0) lossPercent = Math.round((lost / expected) * 1000) / 10;

    const shown = totals.bufferCount - previous.bufferCount;
    if (shown > 0) bufferMs = toMs((totals.bufferDelay - previous.bufferDelay) / shown);
  }

  return {
    totals,
    stats: {
      receivedSize: size(incoming),
      receivedFps: round(incoming?.framesPerSecond),
      receivedKbps,
      lossPercent,
      jitterMs: toMs(incoming?.jitter),
      bufferMs,
      sentSize: size(outgoing),
      sentFps: round(outgoing?.framesPerSecond),
      sentKbps,
      limitedBy: outgoing?.qualityLimitationReason ?? null,
      roundTripMs: toMs(pair?.currentRoundTripTime),
      route: localType && remoteType ? `${localType} > ${remoteType}` : null,
    },
  };
}
