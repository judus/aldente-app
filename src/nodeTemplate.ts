export function template(name: string, starter: string) {
  const title = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  const id = title.replaceAll(" ", "_").toLowerCase();
  const rich = starter === "controls";
  const transform = starter === "transform";
  const ports = rich
    ? `controls: [
                new TextInput('text', default: 'Werft', connectable: true),
                self::settings(),
            ],
            outputs: [
                new Output('message', 'string'),
                new Output('length', 'int'),
            ],`
    : `${transform ? "inputs: [new Input('text', 'string')]," : "controls: [new TextInput('text', default: 'Hello Werft')],"}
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

    public function execute(
        string $text,
        string $mode,
        int $copies,
        int $spacing,
        ExecutionContextInterface $context,
    ): NodeResultInterface {
        // $context->isConnected('text') tells you whether a cable supplied the text.
        $part = $mode === 'upper' ? mb_strtoupper($text) : $text;
        $message = implode(str_repeat(' ', $spacing), array_fill(0, $copies, $part));

        return NodeResult::create([
            'message' => $message,
            'length' => mb_strlen($message),
        ]);
    }`
    : `public function execute(string $text): NodeResultInterface
    {
        return NodeResult::create(['result' => ${transform ? "mb_strtoupper($text)" : "$text"}]);
    }`;
  const imports = [
    "NodeInterface",
    "NodeResult",
    "NodeResultInterface",
    "NodeSchema",
    "NodeSchemaInterface",
    "Output",
    ...(transform ? ["Input"] : ["UI\\TextInput"]),
    ...(rich
      ? [
          "ExecutionContextInterface",
          "UI\\Group",
          "UI\\Row",
          "UI\\Slider",
          "UI\\Knob",
          "UI\\Dropdown",
        ]
      : []),
  ];
  return {
    name,
    revision: null,
    source: `<?php

declare(strict_types=1);

namespace Werft\\Nodes;

${imports
  .sort()
  .map((type) => "use Werft\\Graph\\" + type + ";")
  .join("\n")}

final class ${name} implements NodeInterface
{
    public static function getSchema(): NodeSchemaInterface
    {
        return NodeSchema::create(
            id: '${id}',
            name: '${title}',
            category: 'Custom',
            version: 1,
            ${ports}
        );
    }

    ${body}
}
`,
  };
}
