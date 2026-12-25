import { z } from "zod";
import {
  maxTextLength,
  isHexColor,
  type Layout,
} from "@maduser/aldente-app/graph";
const name = z.string().min(1);
export const nodeType = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,55}_v[1-9][0-9]{0,5}$/);
const field = { key: name, label: name, connectable: z.boolean() };
export const layout: z.ZodType<Layout> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("field"), key: name }),
    z.strictObject({ kind: z.literal("separator") }),
    z.strictObject({
      kind: z.literal("row"),
      children: z.array(layout).min(1),
    }),
    z.strictObject({
      kind: z.literal("group"),
      label: name,
      collapsed: z.boolean(),
      children: z.array(layout).min(1),
    }),
  ]),
);

export const control = z.discriminatedUnion("kind", [
  z.strictObject({
    ...field,
    kind: z.enum(["slider", "knob", "number"]),
    numeric: z.enum(["int", "float"]),
    min: z.number(),
    max: z.number(),
    step: z.number().positive(),
    initial: z.number(),
  }),
  z.strictObject({
    ...field,
    kind: z.literal("dropdown"),
    options: z.array(z.strictObject({ value: name, label: name })).min(1),
    initial: name,
  }),
  z.strictObject({
    ...field,
    kind: z.literal("color"),
    initial: z.string().refine(isHexColor),
  }),
  z.strictObject({
    ...field,
    kind: z.enum(["text", "line"]),
    initial: z.string().max(maxTextLength),
    maxLength: z.int().min(1).max(maxTextLength),
  }),
  z.strictObject({
    ...field,
    kind: z.literal("toggle"),
    initial: z.boolean(),
  }),
]);
