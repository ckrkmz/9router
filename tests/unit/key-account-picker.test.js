import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import KeyAccountPicker from "@/app/(dashboard)/dashboard/endpoint/components/KeyAccountPicker";
import { createKeyRequest } from "@/app/(dashboard)/dashboard/endpoint/components/createKeyRequest";
import { MAX_KEY_CONNECTIONS } from "@/shared/constants/keyConnections";

const buttons = vi.hoisted(() => new Map());
vi.mock("@/shared/components", () => ({
  Button(props) {
    buttons.set(props.children.props.children, props);
    return props.children;
  },
}));

afterEach(() => {
  buttons.clear();
  vi.unstubAllGlobals();
});

const connections = [
  { id: "a", provider: "openai", name: "Work", email: "work@example.org" },
  { id: "b", provider: "node-1", displayName: "Research", providerSpecificData: { nodeName: "Lab" } },
  { id: "c", provider: "openai", email: "other@example.org" },
];

it("groups accounts, labels custom nodes and toggles IDs without submitting the form", () => {
  const onChange = vi.fn();
  const selected = ["a", "removed"];
  const html = renderToStaticMarkup(createElement(KeyAccountPicker, {
    connections, selected, onChange, original: selected,
  }));
  expect(html.match(/<legend[^>]*>OpenAI<\/legend>/g)).toHaveLength(1);
  expect(html).toContain(">Lab</legend>");
  const work = buttons.get("Work · work@example.org");
  expect(work.type).toBe("button");
  expect(work["aria-pressed"]).toBe(true);
  work.onClick();
  expect(onChange).toHaveBeenLastCalledWith(["removed"]);
  buttons.get("Research").onClick();
  expect(onChange).toHaveBeenLastCalledWith(["a", "removed", "b"]);
  buttons.get("Deleted account: removed").onClick();
  expect(onChange).toHaveBeenLastCalledWith(["a"]);
});

it("allows deselection at the cap without permitting additional accounts", () => {
  const selected = ["a", ...Array.from({ length: MAX_KEY_CONNECTIONS - 1 }, (_, i) => String(i))];
  renderToStaticMarkup(createElement(KeyAccountPicker, { connections, selected, onChange: vi.fn() }));
  expect(buttons.get("Research").disabled).toBe(true);
  expect(buttons.get("Work · work@example.org").disabled).toBe(false);
});

it.each([
  { selected: ["b", "c"], expected: { name: "Build", allowedConnections: ["b", "c"] } },
  { selected: [], expected: { name: "Build" } },
])("sends one create request with the selected policy: $selected", async ({ selected, expected }) => {
  const send = vi.fn().mockResolvedValue(Response.json({ key: "created" }, { status: 201 }));
  vi.stubGlobal("fetch", send);
  await createKeyRequest({ name: "Build" }, selected);
  expect(send).toHaveBeenCalledTimes(1);
  const [path, options] = send.mock.calls[0];
  expect(path).toBe("/api/keys");
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toEqual(expected);
});
