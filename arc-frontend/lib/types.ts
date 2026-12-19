export type NavSectionId =
  | "overview"
  | "data-diode"
  | "network-monitoring"
  | "ai-threat-detection"
  | "behavioural-analysis"
  | "tls-fingerprinting"
  | "alerts-analytics"
  | "system-health"
  | "arc-intelligence"
  | "settings";

export interface CaptureStatus {
  status: "Monitoring Active" | "Monitoring Stopped" | "Capture Error" | "Agent Disconnected" | string;
  running: boolean;
  interface: string | null;
  bpf_filter: string;
  npcap_enabled: boolean;
  started_at: string | null;
  last_packet_at: string | null;
  captured_packets: number;
  persisted_packets: number;
  dropped_packets: number;
  queue_depth: number;
  alerts_generated: number;
  restart_attempts: number;
  last_error: string | null;
  agent_id?: string | null;
  hostname?: string | null;
  online?: boolean;
  heartbeat_age_sec?: number | null;
  last_heartbeat?: string | null;
  pending_queue_size?: number;
}

export interface FlowMetrics {
  total_packets: number;
  total_bytes: number;
  active_flows: number;
  packets_per_second: number;
  bytes_per_second: number;
  average_flow_duration: number;
  top_sources: Array<{ ip: string; packets: number }>;
  top_destinations: Array<{ ip: string; packets: number }>;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  capture?: CaptureStatus;
}

export interface EntropyStats {
  destination_port_entropy: number;
  source_ip_entropy: number;
  protocol_entropy: number;
}

export interface FlowIatStats {
  mean_iat: number;
  min_iat: number;
  max_iat: number;
  std_iat: number;
  iat_values: number[];
}

export interface IatResponse extends FlowIatStats {
  flow_count: number;
  flow_iat: Record<string, FlowIatStats>;
}

export interface DashboardResponse {
  total_packets: number;
  total_alerts: number;
  entropy: EntropyStats;
  iat: IatResponse;
  tls: {
    total_tls_connections: number;
  };
  flow_metrics?: FlowMetrics;
  protocol_distribution?: Record<string, number>;
  data_sources?: Record<string, number>;
  capture?: CaptureStatus;
}

export interface TrafficRecord {
  id: number;
  timestamp: string;
  timestamp_epoch: number;
  src_ip: string;
  dst_ip: string;
  src_port: number | null;
  dst_port: number | null;
  protocol: string;
  packet_size: number;
  ttl: number;
  tcp_flags?: string | null;
  flow_id: string;
  is_dns: boolean;
  tls_handshake_type: string | null;
  tls_version: string | null;
  ja3_string: string | null;
  ja3_hash: string | null;
  data_source?: string | null;
}

export interface TrafficResponse {
  total_records: number;
  traffic: TrafficRecord[];
}

export interface ThreatRecord extends TrafficRecord {
  is_anomaly: boolean;
  anomaly_score: number;
  category: string;
  severity: string;
  explanation: string;
}

export interface ThreatsResponse {
  total_threats: number;
  message?: string;
  threats: ThreatRecord[];
}

export interface AlertRecord {
  id: number;
  flow_id: string;
  src_ip?: string | null;
  dst_ip?: string | null;
  category: string;
  severity: string;
  timestamp: string;
  anomaly_score?: number | null;
  explanation: string | null;
  status: string;
  data_source?: string | null;
}

export interface AlertsResponse {
  total_alerts: number;
  alerts: AlertRecord[];
}

export interface GenerateAlertsResponse {
  message: string;
  new_alerts: number;
  total_alerts: number;
  alerts?: Array<{
    flow_id: string;
    category: string;
    severity: string;
    timestamp: string;
    anomaly_score?: number;
    explanation?: string;
    status: string;
  }>;
}

export interface TlsHandshakeRecord {
  flow_id: string | null;
  src_ip: string | null;
  dst_ip: string | null;
  src_port: number | null;
  dst_port: number | null;
  handshake_type: string;
  tls_version: string | null;
  ja3_string: string | null;
  ja3_hash: string | null;
  timestamp: string | null;
}

export interface TlsResponse {
  total_tls_connections: number;
  tls_handshakes: TlsHandshakeRecord[];
}

export interface ArcTelemetryState {
  health: HealthResponse | null;
  dashboard: DashboardResponse | null;
  traffic: TrafficRecord[];
  trafficTotal: number;
  threats: ThreatRecord[];
  threatsMessage: string | null;
  alerts: AlertRecord[];
  alertsTotal: number;
  tlsHandshakes: TlsHandshakeRecord[];
  tlsTotal: number;
  latencyMs: number | null;
  connected: boolean;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}
