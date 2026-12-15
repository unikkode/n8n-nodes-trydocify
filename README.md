# @trydocify/n8n-nodes-trydocify

An [n8n](https://n8n.io) community node for [TryDocify](https://trydocify.com), the JSON to PDF API.
Generate invoice, receipt, certificate and report PDFs inside your workflows and pass them to Gmail,
Google Drive, Slack or any node that takes a file.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/):
in n8n, open **Settings → Community Nodes → Install** and enter `@trydocify/n8n-nodes-trydocify`.

## Credentials

Create a **TryDocify API** credential with your API key (it starts with `dfy_live_`). The
[free plan](https://trydocify.com/signup?ref=n8n-node) includes 50 PDFs a month, no card.
n8n checks the key against `GET /api/v1/usage` when you save the credential.

## Operations

**Generate PDF**

- **Document**: the TryDocify document as JSON. Use expressions to fill in values from earlier nodes,
  for example `"title": "Invoice {{ $json.number }}"`. Schema: https://trydocify.com/docs#document
- **Put Output File in Field**: the binary field for the PDF (default `data`).
- **Options → File Name**: overrides the document's `fileName`.
- **Options → Test Mode**: free, watermarked renders while you build (200 a day per key).

Output: the PDF as binary data, plus `fileName`, `pageCount`, `sizeBytes`, `renderTimeMs`,
`creditsRemaining` and `test` in the JSON.

**Get Usage**: plan, remaining credits and today's test renders.

The node can also be used as an AI Agent tool.

### Example document

```json
{
  "fileName": "invoice-1001.pdf",
  "title": "Invoice #1001",
  "blocks": [
    { "type": "keyValue", "items": [{ "key": "Billed to", "value": "Globex Corp." }] },
    {
      "type": "table",
      "columns": [{ "header": "Item" }, { "header": "Amount", "align": "right" }],
      "rows": [["Design audit", "$1,200.00"]],
      "footer": [["Total", "$1,200.00"]]
    }
  ]
}
```

## Compatibility

Built with `@n8n/node-cli` and tested with n8n 2.x. No runtime dependencies.

## Resources

- [TryDocify documentation](https://trydocify.com/docs)
- [n8n and Make guide](https://trydocify.com/guides/n8n-make-pdf-generation)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Develop

```sh
npm install
npm run lint
npm run build
npm run dev      # starts n8n with this node loaded, at http://localhost:5678
```

## Release

Publishing runs only in GitHub Actions (`.github/workflows/publish.yml`), with npm provenance, as n8n
requires for verified nodes. Locally run `npm run release`: it lints, builds, bumps the version,
updates `CHANGELOG.md`, tags and pushes; the tag starts the publish workflow.

## License

[MIT](LICENSE)
