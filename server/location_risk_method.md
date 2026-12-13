# ShadeSync Heat-Risk Score (Location Intelligence)

- **Model Name**: ShadeSync Heat-Risk Score (Simplified)
- **Scale**: 0–100 (`0–24` LOW, `25–49` MODERATE, `50–74` HIGH, `75–100` CRITICAL)
- **Inputs & Weights**:
  - Air Temperature (`temperature_2m`): `0.35`
  - Apparent Temperature (`apparent_temperature`): `0.25`
  - Relative Humidity (`relative_humidity_2m`): `0.15`
  - Solar Radiation (`shortwave_radiation`): `0.15`
  - UV Index (`uv_index`): `0.10`
  - Wind Relief (`wind_speed_10m`): subtracts up to `12` points (`wind * 0.3`)
- **Note**: This is a transparent, simplified prototype index, not UTCI or a medically validated heat index.
