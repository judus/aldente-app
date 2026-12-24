export type Issue = { from: number; to: number; message: string };
export type Request = {
  id: number;
  source: string;
  position?: number;
  build?: boolean;
};
export type Analysis = {
  issues: Issue[];
  completions?: string[];
  compiled?: { code: string; schema: unknown };
};
export type Reply = ({ id: number } & Analysis) | { id: number; error: string };
