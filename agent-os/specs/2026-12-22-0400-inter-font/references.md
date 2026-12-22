# References

- Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` ("Type": Inter, money tabular)
- ADR 0022; B337 `agent-os/specs/2026-12-22-0200-ui-v4-spikes/spike-report.md` ("Inter embed")
- B338 `agent-os/specs/2026-12-22-0300-jovi-tokens` (`tokens.text`, `legacy`)
- Inter (SIL OFL 1.1): `@fontsource-variable/inter` 5.3.2 (web), `@expo-google-fonts/inter`
  0.4.3 (phone); both keep the `tnum` feature
- expo-font 58 config plugin: `ios.fonts`, `android.fonts[].fontDefinitions` (XML font family)
- `apps/api/src/platform/http/web-host.ts` (serves `.woff2`, CSP `font-src 'self'`)
