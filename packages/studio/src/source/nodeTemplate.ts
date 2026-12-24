export function template(name: string, starter: string) {
  const id = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  const rich = starter === "controls";
  const transform = starter === "transform";
  const ports = rich
    ? `controls: [
                new TextInput('text', default: 'AlDente', connectable: true),
                self::settings(),
            ],
            outputs: [
                new Output('message', 'string'),
                new Output('length', 'int'),
            ],`
    : `${transform ? "inputs: [new Input('text', 'string')]," : "controls: [new TextInput('text', default: 'Hello AlDente')],"}
            outputs: [new Output('result', 'string')],`;
  const body = rich
    ? `private static function settings(): Group
    {
        return new Group('Format', [
            new Dropdown('mode', options: [
                'keep' => 'Original',
                'upper' => 'Uppercase',
            ], default: 'keep'),
            new Row([
                new Slider('copies', min: 1, max: 5, step: 1, default: 2),
                new Knob('spacing', min: 0, max: 8, step: 1, default: 1),
            ]),
        ]);
    }

    public function execute(ExecutionContextInterface $context): array
    {
        $text = $context->getString('text');
        $mode = $context->getString('mode');
        $copies = $context->getInt('copies');
        $spacing = $context->getInt('spacing');

        $part = $mode === 'upper' ? mb_strtoupper($text) : $text;
        $message = implode(str_repeat(' ', $spacing), array_fill(0, $copies, $part));

        return [
            'message' => $message,
            'length' => mb_strlen($message),
        ];
    }`
    : `public function execute(ExecutionContextInterface $context): array
    {
        return ['result' => ${transform ? "mb_strtoupper($context->getString('text'))" : "$context->getString('text')"}];
    }`;
  const imports = [
    "NodeInterface",
    "ExecutionContextInterface",
    "NodeSchema",
    "Output",
    ...(transform ? ["Input"] : ["UI\\TextInput"]),
    ...(rich
      ? ["UI\\Group", "UI\\Row", "UI\\Slider", "UI\\Knob", "UI\\Dropdown"]
      : []),
  ];
  return {
    name,
    revision: null,
    source: `<?php

declare(strict_types=1);

namespace Maduser\\Aldente\\Nodes;

${imports
  .sort()
  .map(
    (type) =>
      "use Maduser\\Aldente\\" +
      (type.startsWith("UI\\") ? type : "Graph\\" + type) +
      ";",
  )
  .join("\n")}

final class ${name} implements NodeInterface
{
    public static function getSchema(): NodeSchema
    {
        return NodeSchema::create(
            id: '${id}',
            ${ports}
        );
    }

    ${body}
}
`,
  };
}
