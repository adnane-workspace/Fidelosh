# Color and typography

Use the CSS variables already available in `frontend/src/style.css`. Map component states to semantic roles and change tokens in CSS only when the implementation needs them.

| Role | Reference | Application |
| --- | --- | --- |
| Platform navy | `#0d1b2a` | Dark surfaces, primary text on light surfaces and primary app actions |
| Warm sand | `#e0e1dd` | Primary controls on dark marketing surfaces and warm auth backgrounds |
| Soft stone | `#ecece9` | Secondary surface or inactive control grouping |
| Secondary text | `#415a77` | Supporting text on light surfaces |
| White | `#ffffff` | High-emphasis content over navy and light card interiors |
| Loyalty emerald | `#087755` | Fidelosh participation, rewards, success and optional conversion accents |

Use Plus Jakarta Sans for marketing display headings and Inter for body text and controls. Inter also works for application headings, as on the public Scanosh login. The existing Fidelosh heading stack is suitable when updating individual screens.

A muted color on white can fall below the text contrast target. Use the stronger secondary text token for dates, metric labels and instructions when needed. Use the softer blue-gray in decorative or inactive states after checking contrast.

Merchant colors can tint cards and public headers. Use a controlled light tint for large surfaces and derive a sufficiently dark action color. Check both very light and very dark merchant inputs. Use a solid white field behind QR codes and keep the quiet zone unobstructed.

[Measured values and source pages](scanosh-observations.md)
