// The virtual editor project includes the actual graph and runtime declarations.
type ScalarSignal = "string" | "bool" | "int" | "float";
type NodePort = {
  id: string;
  label: string;
  signal: ScalarSignal | `list<${ScalarSignal}>`;
};
type NodeSchema = {
  id: string;
  title: string;
  category: string;
  inputs: NodePort[];
  outputs: NodePort[];
  controls: (Exclude<
    import("./catalog").Control,
    { kind: "menu" | "cycle" | "integer" }
  > & { connectable: boolean })[];
  layout?: import("./catalog").Layout[];
};
type ExecutionContext = Pick<
  import("./context").ExecutionContext,
  | "id"
  | "values"
  | "isConnected"
  | "get"
  | "getString"
  | "getInt"
  | "getNumber"
  | "getBool"
  | "getList"
> & {
  emit(
    event: Extract<import("./context").Effect, { kind: "output" | "log" }>,
  ): void | Promise<void>;
};
type Outputs = import("./context").Ports;
