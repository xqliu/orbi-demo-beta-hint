import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.value = "";
    this.textContent = "";
    this.className = "";
    this.type = "";
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = [...children]; }
  addEventListener(type, listener) { (this.listeners[type] ||= []).push(listener); }
  dispatch(type, event = {}) {
    for (const listener of this.listeners[type] || []) listener({ preventDefault() {}, ...event });
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  focus() {}
  querySelectorAll(tag) {
    const result = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child.tagName === tag.toUpperCase()) result.push(child);
        visit(child);
      }
    };
    visit(this);
    return result;
  }
}

function createDocument() {
  const elements = {};
  for (const id of ["#new-todo", "#title", "#list", "#app-status", "#input-error", "#empty-list"]) {
    elements[id] = new Element(id === "#list" ? "ul" : id === "#title" ? "input" : "div");
  }
  const clearButton = new Element("button");
  clearButton.disabled = true;
  elements["#clear-completed"] = clearButton;
  const filterButtons = ["all", "active", "done"].map((filter) => {
    const button = new Element("button");
    button.dataset.filter = filter;
    return button;
  });
  globalThis.document = {
    querySelector: (selector) => elements[selector] || null,
    querySelectorAll: (selector) => (selector === "[data-filter]" ? filterButtons : []),
    createElement: (tag) => new Element(tag),
  };
  return { elements, clearButton, filterButtons };
}

test("index.html renders a Clear completed button below the list", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const listIndex = html.indexOf('id="list"');
  const buttonIndex = html.indexOf('id="clear-completed"');
  assert.ok(listIndex >= 0, "list exists");
  assert.ok(buttonIndex > listIndex, "Clear completed button appears below the list");
  assert.match(html.slice(buttonIndex - 120, buttonIndex + 120), /<button[^>]*id="clear-completed"[^>]*>Clear completed<\/button>/);
});

test("Clear completed is enabled only with done todos and removes them", async () => {
  const { elements, clearButton, filterButtons } = createDocument();
  await import(`../src/app.js?test=${Date.now()}`);
  const list = elements["#list"];

  // Initial list has completed tasks, so the button is clickable.
  assert.equal(list.children.length, 5);
  assert.equal(clearButton.disabled, false);

  clearButton.dispatch("click");
  assert.deepEqual(list.children.map((item) => item.children[0].children[1].textContent), [
    "Ask Orbi to add Clear completed",
    "Open your delivered change on your Pages site",
    "Connect your own project",
  ]);
  assert.equal(list.children.some((item) => item.children[0].children[0].checked), false);
  assert.equal(clearButton.disabled, true);
  assert.equal(elements["#app-status"].textContent, "Completed tasks cleared.");

  // Checking a task re-enables the button, and clearing removes it.
  const firstCheckbox = list.querySelectorAll("input")[0];
  firstCheckbox.checked = true;
  firstCheckbox.dispatch("change");
  assert.equal(clearButton.disabled, false);

  clearButton.dispatch("click");
  assert.deepEqual(list.children.map((item) => item.children[0].children[1].textContent), [
    "Open your delivered change on your Pages site",
    "Connect your own project",
  ]);
  assert.equal(clearButton.disabled, true);

  // The Done filter shows the empty message after clearing.
  filterButtons[2].dispatch("click");
  assert.equal(list.children.length, 0);
  assert.equal(elements["#empty-list"].hidden, false);
});
