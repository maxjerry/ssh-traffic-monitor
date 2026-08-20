export interface TrafficSample {
  timestamp: number;
  upBps: number;
  downBps: number;
}

export interface ByteCounters {
  upBytes: number;
  downBytes: number;
}
