# CICIoT2023 39-Feature Schema & Flow Semantics

The KRONOS inference engine expects 39 network flow features aligned with the **CICIoT2023** benchmark.

---

## 1. Feature Columns and Physical Semantics

| Index | Feature Column | Data Type | Physical Semantics | Baseline Mean ($\mu$) | Baseline Std ($\sigma$) |
|:---:|---|---|---|:---:|:---:|
| 0 | `Header_Length` | float | Average IP + Transport header length per packet (bytes) | 14.05 | 9.87 |
| 1 | `Protocol Type` | float | IP Protocol number (6=TCP, 17=UDP, 1=ICMP, 47=GRE) | 6.82 | 4.31 |
| 2 | `Duration` | float | Total flow duration in seconds | 0.04 | 0.18 |
| 3 | `Rate` | float | Flow packet rate (packets per second) | 48.21 | 142.50 |
| 4 | `Srate` | float | Source packet transmission rate | 46.12 | 138.20 |
| 5 | `Drate` | float | Destination packet transmission rate | 2.09 | 15.40 |
| 6 | `fin_flag_number` | float | Fraction of packets with TCP FIN flag | 0.02 | 0.11 |
| 7 | `syn_flag_number` | float | Fraction of packets with TCP SYN flag | 0.18 | 0.35 |
| 8 | `rst_flag_number` | float | Fraction of packets with TCP RST flag | 0.01 | 0.08 |
| 9 | `psh_flag_number` | float | Fraction of packets with TCP PSH flag | 0.05 | 0.20 |
| 10 | `ack_flag_number` | float | Fraction of packets with TCP ACK flag | 0.65 | 0.42 |
| 11 | `ece_flag_number` | float | Fraction of packets with TCP ECE flag | 0.00 | 0.01 |
| 12 | `cwr_flag_number` | float | Fraction of packets with TCP CWR flag | 0.00 | 0.01 |
| 13 | `ack_count` | float | Total cumulative count of ACK packets | 12.40 | 45.10 |
| 14 | `syn_count` | float | Total cumulative count of SYN packets | 4.20 | 28.60 |
| 15 | `fin_count` | float | Total cumulative count of FIN packets | 0.40 | 2.10 |
| 16 | `urg_count` | float | Total cumulative count of URG packets | 0.00 | 0.01 |
| 17 | `rst_count` | float | Total cumulative count of RST packets | 0.20 | 1.80 |
| 18 | `HTTP` | float | Protocol indicator for HTTP (port 80) | 0.08 | 0.25 |
| 19 | `HTTPS` | float | Protocol indicator for HTTPS / TLS (port 443) | 0.22 | 0.38 |
| 20 | `DNS` | float | Protocol indicator for DNS (port 53) | 0.04 | 0.18 |
| 21 | `Telnet` | float | Protocol indicator for Telnet (port 23) | 0.01 | 0.08 |
| 22 | `SMTP` | float | Protocol indicator for SMTP (port 25) | 0.00 | 0.02 |
| 23 | `SSH` | float | Protocol indicator for SSH (port 22) | 0.01 | 0.06 |
| 24 | `IRC` | float | Protocol indicator for IRC (port 6667) | 0.00 | 0.01 |
| 25 | `TCP` | float | Fraction of flow packets transported via TCP | 0.78 | 0.39 |
| 26 | `UDP` | float | Fraction of flow packets transported via UDP | 0.18 | 0.36 |
| 27 | `DHCP` | float | Protocol indicator for DHCP (ports 67/68) | 0.01 | 0.07 |
| 28 | `ARP` | float | Protocol indicator for ARP | 0.02 | 0.12 |
| 29 | `ICMP` | float | Protocol indicator for ICMP | 0.01 | 0.09 |
| 30 | `IPv` | float | Indicator for IPv4 packet presence | 0.99 | 0.05 |
| 31 | `LLC` | float | Logical Link Control encapsulation indicator | 0.99 | 0.05 |
| 32 | `Tot sum` | float | Total cumulative byte volume across all packets | 14820.5 | 48200.0 |
| 33 | `Min` | float | Minimum observed packet length in the flow (bytes) | 54.0 | 22.0 |
| 34 | `Max` | float | Maximum observed packet length in the flow (bytes) | 1420.0 | 320.0 |
| 35 | `AVG` | float | Arithmetic mean of packet lengths (bytes) | 184.26 | 210.40 |
| 36 | `Std` | float | Standard deviation of packet lengths (bytes) | 88.50 | 95.20 |
| 37 | `Tot size` | float | **Mean packet size across the flow** ($\equiv \text{AVG}$) | 184.26 | 210.40 |
| 38 | `IAT` | float | Mean inter-arrival time between consecutive packets (s) | 0.024 | 0.120 |

---

## 2. Key Dataset Semantic Nuances

### `Tot size` vs `Tot sum`:
In the original **CICIoT2023** dataset, `Tot size` is the **mean packet size** of the flow (verified by `scaler.mean_[37] == scaler.mean_[35] == 184.26`), while `Tot sum` represents the **total cumulative bytes** transferred across all packets in the flow.

### `Header_Length`:
In raw packet capture, `Header_Length` is computed as the average per-packet IP header length plus transport layer header length (typically 20 bytes for IPv4 + 20-32 bytes for TCP, or 8 bytes for UDP).

### Inter-Arrival Time (`IAT`):
Computed as the mean delta between consecutive packet timestamps in the capture window:
$$\text{IAT} = \frac{1}{N - 1} \sum_{i=1}^{N-1} (t_{i+1} - t_i)$$
High-volume flooding attacks (e.g. `DDoS-SYN_Flood`, `DDoS-UDP_Flood`) produce near-zero IATs ($< 10^{-4}$ s), whereas legitimate IoT telemetry exhibits significantly higher IATs ($> 0.1$ s).
