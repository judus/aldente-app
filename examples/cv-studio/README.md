# CV Review

[Open the sample definition](src/sample.ts) or edit [Mira Linden’s fictional YAML](assets/mira.yaml). The browser example uses a nine-node graph. Run creates an in-memory proof. Turn pages in Preview PDF or expand it for reading. Continue releases the same bytes to Save PDF. Cancel ends that run before any download is offered. Changes made during review apply to the next run.

## Editing a CV

Use the schema 6 document in the example as a template. Import YAML reads a UTF-8 file up to 64 KiB into the workflow. Drafts and exported workflow JSON include the entire text. Keep personal data out of shared examples. Web links become PDF annotations and are never fetched while rendering.

[Schema validation](src/schema.ts) checks the source. [The node definitions](src/index.ts) apply visibility, labels, project order, colors, page settings and typography. Use **By name** to lead with a project from your own YAML. [The renderer](src/render.ts) uses an A4 design grid scaled to the selected sheet. It divides employment history after six entries. Hide short sections with fewer than two entries. An overflow error identifies the page to adjust.

The example bundles Noto Sans, Liberation Sans and Liberation Serif. The static release includes [Noto](assets/FONT-LICENSE.txt) and [Liberation](assets/LIBERATION-LICENSE.txt) notices. The application supplies font bytes locally. Tests load the same fonts from disk.
