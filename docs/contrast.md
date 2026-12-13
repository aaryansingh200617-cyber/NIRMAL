# WCAG AA Contrast Audit

All pairs computed with `contrastRatio()` in `src/utils/contrast.ts`.

## Theme Tokens & UI Pairs

| Pair | Foreground | Background | Ratio | Requirement | Status |
|---|---|---|---|---|---|
| ink on bg | `#263b34` | `#f5f7f5` | **11.10:1** | 4.5:1 (normal text) | PASS |
| ink on surface | `#263b34` | `#ffffff` | **11.95:1** | 4.5:1 (normal text) | PASS |
| ink on mint | `#263b34` | `#ddf4e8` | **10.34:1** | 4.5:1 (normal text) | PASS |
| ink on sky | `#263b34` | `#eaf3fa` | **10.64:1** | 4.5:1 (normal text) | PASS |
| ink on warning-soft | `#263b34` | `#fdf3dc` | **10.83:1** | 4.5:1 (normal text) | PASS |
| muted on bg | `#51655d` | `#f5f7f5` | **5.79:1** | 4.5:1 (normal text) | PASS |
| muted on surface | `#51655d` | `#ffffff` | **6.23:1** | 4.5:1 (normal text) | PASS |
| primary-dark on mint | `#0f6444` | `#ddf4e8` | **6.21:1** | 4.5:1 (normal text) | PASS |
| primary-dark on surface | `#0f6444` | `#ffffff` | **7.18:1** | 4.5:1 (normal text) | PASS |
| white on primary | `#ffffff` | `#16845b` | **4.68:1** | 4.5:1 (normal text) | PASS |
| white on primary-dark | `#ffffff` | `#0f6444` | **7.18:1** | 4.5:1 (normal text) | PASS |
| danger-ink on danger-soft | `#8f2626` | `#fceaea` | **7.32:1** | 4.5:1 (normal text) | PASS |
| danger-ink on surface | `#8f2626` | `#ffffff` | **8.49:1** | 4.5:1 (normal text) | PASS |
| primary focus ring on surface | `#16845b` | `#ffffff` | **4.68:1** | 3.0:1 (UI component) | PASS |
| primary on bg | `#16845b` | `#f5f7f5` | **4.35:1** | 3.0:1 (UI component) | PASS |

## AQI Category Badges

| Standard | Category | Text | Badge Color | Ratio | Status |
|---|---|---|---|---|---|
| CPCB | Good | `#10231d` | `#00B050` | **5.72:1** | PASS |
| CPCB | Satisfactory | `#10231d` | `#92D050` | **8.87:1** | PASS |
| CPCB | Moderately polluted | `#10231d` | `#FFFF00` | **15.28:1** | PASS |
| CPCB | Poor | `#10231d` | `#FF9900` | **7.66:1** | PASS |
| CPCB | Very poor | `#ffffff` | `#D90000` | **5.32:1** | PASS |
| CPCB | Severe | `#ffffff` | `#8B0000` | **10.01:1** | PASS |
| US | Good | `#10231d` | `#00E400` | **9.45:1** | PASS |
| US | Moderate | `#10231d` | `#FFFF00` | **15.28:1** | PASS |
| US | Unhealthy for sensitive groups | `#10231d` | `#FF7E00` | **6.43:1** | PASS |
| US | Unhealthy | `#ffffff` | `#D90000` | **5.32:1** | PASS |
| US | Very unhealthy | `#ffffff` | `#8F3F97` | **6.31:1** | PASS |
| US | Hazardous | `#ffffff` | `#7E0023` | **10.99:1** | PASS |
| EU | Good | `#10231d` | `#50F0E6` | **11.68:1** | PASS |
| EU | Fair | `#10231d` | `#50CCAA` | **8.25:1** | PASS |
| EU | Moderate | `#10231d` | `#F0E641` | **12.58:1** | PASS |
| EU | Poor | `#10231d` | `#FF5050` | **5.09:1** | PASS |
| EU | Very poor | `#ffffff` | `#960032` | **8.96:1** | PASS |
| EU | Extremely poor | `#ffffff` | `#7D2181` | **8.73:1** | PASS |
