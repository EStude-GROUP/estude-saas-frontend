# Vietnam address catalogue

`units.json` is a reduced Vietnamese-only snapshot from [Vietnamese Provinces Database v5.2.0](https://github.com/thanglequoc/vietnamese-provinces-database/tree/v5.2.0), commit `62b1abdfe39625289c37a58ef6678e9db3d37f84`, generated 2026-09-20, retrieved 2026-12-03. Latest decree recorded upstream: `388/NQ-UBTVQH16`.

Source: `json/vn_only_simplified_json_generated_data_vn_units.json`. Projection: `Code` → `code`, `FullName` → `name`, `Wards` → `wards` with the same code/name projection; postal fields are omitted. Codes remain strings, including leading zeroes. Contains 34 provincial units and 3,321 commune-level units (wards, communes and special administrative zones), with no district level.

The dataset is community maintained, not an official government service. Its MIT license is retained in `LICENSE`. Update by pinning a reviewed upstream release, repeating the projection and verifying code uniqueness and parent membership. The bundled snapshot avoids third-party network requests from user forms. Existing free-text addresses are preserved; no automatic mapping from old boundaries is attempted.
