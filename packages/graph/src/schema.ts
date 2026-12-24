import { z } from "zod";
export const maxTextLength = 65536;
export const workflowBytes = 256 * 1024;
const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/)
  .refine((x) => !(x in Object.prototype));
export const route = z.strictObject({
  id: id.refine((value) => /^[a-z][a-zA-Z0-9_]*$/.test(value)),
  label: z
    .string()
    .max(48)
    .refine((value) => value.trim() !== ""),
  value: z.string().max(120),
});
export type Route = z.infer<typeof route>;
const endpoint = z.strictObject({ node: id, port: id });
const bindings = z.array(z.strictObject({ id, target: endpoint })).max(128);
const coord = z.number().min(-1e6).max(1e6);
const point = z.strictObject({ x: coord, y: coord });
const extent = z.number().min(1).max(8192);
const appearance = {
  id,
  position: point,
  size: z.strictObject({ width: extent, height: extent.optional() }).optional(),
  tint: z.string().regex(/^#[0-9a-fA-F]{6}$/),
};
const annotation = z.discriminatedUnion("kind", [
  z.strictObject({
    ...appearance,
    kind: z.literal("note"),
    text: z.string().max(4096),
  }),
  z.strictObject({
    ...appearance,
    kind: z.literal("frame"),
    text: z.string().min(1).max(80),
    members: z.array(id).max(500),
  }),
]);
export type Annotation = z.infer<typeof annotation>;
const graph = z.strictObject({
  annotations: z.array(annotation).max(128).optional(),
  nodes: z
    .array(
      z.strictObject({
        id,
        title: z
          .string()
          .max(80)
          .regex(/^[^\r\n]*\S[^\r\n]*$/)
          .optional(),
        tint: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional(),
        position: point,
        size: z
          .strictObject({ width: extent, height: extent.optional() })
          .optional(),
        type: id,
        routes: z.array(route).min(1).max(32).optional(),
        asType: z.string().min(1).max(255).optional(),
        onError: z.literal(true).optional(),
        collapsed: z.literal(true).optional(),
        values: z.record(
          id,
          z.union([z.string().max(maxTextLength), z.number(), z.boolean()]),
        ),
      }),
    )
    .max(500),
  cables: z
    .array(
      z.strictObject({
        from: endpoint,
        to: endpoint,
        waypoints: z.array(point).min(1).max(64).optional(),
      }),
    )
    .max(1000),
});
export const document = z.strictObject({
  format: z.literal(1),
  root: graph,
  interface: z
    .strictObject({ inputs: bindings, parameters: bindings, outputs: bindings })
    .optional(),
  definitions: z
    .array(
      z.strictObject({
        id,
        name: z.string().trim().min(1).max(48),
        publication: z
          .strictObject({
            family: z.uuid(),
            version: z.number().int().positive(),
          })
          .optional(),
        graph: graph.refine((g) => g.nodes.length > 0),
        inputs: bindings,
        outputs: bindings,
        parameters: bindings,
      }),
    )
    .max(64),
});
export type Project = z.infer<typeof document>;
export type Definition = Project["definitions"][number];
export type Scene = Project["root"];
export type Block = Scene["nodes"][number];
export type Values = Block["values"];
