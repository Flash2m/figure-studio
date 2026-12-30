// Opening a previous export makes that version the new baseline.
// Only the current project is serialized, never a second copy of old edits.
const openedState = project.figures.map((g) => JSON.stringify(g.edits || {}));
const openedModels = project.figures.map(({edits, ...model}) => model);
const currentModels = openedModels.slice();
let savedState = openedState.slice(), savedModels = currentModels.slice();
let savedPins=JSON.stringify(project.sidePreferences?.pins||{});

function modelEntry() {
  return {model: currentModels[active], edits: snapshot()};
}
function installModel(model, edits) {
  currentModels[active] = model;
  E = edits;
  project.figures[active] = f = {...model, edits};
  // Row IDs can have a different meaning on either side of a replacement.
  selected = [];
  scopeOrigin=null;
  focusChar = -1;
  pendingPin = regionDraft = lastChoice = paintSelection = null;
  activeVertex = activePathVertex = 0;
  tab = "props";
}
function commitModel(model, edits) {
  const before = modelEntry();
  installModel(model, edits);
  remember(before);
  render(false);
}
const changedFigures = new Set();
function detectChanges() {
  if (snapshot() === savedState[active] && currentModels[active] === savedModels[active]) changedFigures.delete(active);
  else changedFigures.add(active);
  dirty = changedFigures.size > 0 || JSON.stringify(panelPrefs.pins)!==savedPins;
}
function markProjectSaved() {
  savedState = project.figures.map((g) => JSON.stringify(g.edits || {}));
  savedModels = currentModels.slice();
  savedPins=JSON.stringify(panelPrefs.pins);
  changedFigures.clear();
  dirty = false;
}
function sceneAtOpening() {
  return isolatedScene(openedModels[active], JSON.parse(openedState[active])).svg;
}
function compareFigure() {
  if (drag || regionDraft) return notify("请先结束绘制或按 Esc 取消");
  if (pendingPin) cancelPin();
  const dataChanged = currentModels[active] !== openedModels[active];
  const different = dataChanged || snapshot() !== openedState[active];
  const src = [sceneAtOpening(), exportSvg()].map((s) =>
    URL.createObjectURL(new Blob([s], { type: "image/svg+xml;charset=utf-8" })),
  );
  popup(
    "修改对照 · " + f.name,
    '<div id="compareView" data-view="both">' +
      '<div class="seg"><button data-view="first">打开时</button><button data-view="both" class="active">并排</button><button data-view="last">当前</button></div>' +
      '<div class="comparisons">' +
      src
        .map(
          (url, i) =>
            "<figure><figcaption>" +
            (i ? "当前" : "打开时") +
            '</figcaption><img src="' +
            url +
            '" alt="' +
            (i ? "当前版本" : "打开时的版本") +
            '"></figure>',
        )
        .join("") +
      '</div><div class="compareNote"><small>' +
      (dataChanged ? "绘图数据已替换。恢复会同时还原数据和手调设置，可撤销。" : different ? "以本次打开的版本为准。恢复后仍可撤销。" : "本图与打开时的设置相同。") +
      "</small>" +
      (different ? button("resetall", "恢复到打开时", "reset") : "") +
      button("close", "继续编辑") +
      "</div></div>",
  );
  const modal = $("#modal"),
    view = $("#compareView");
  modal.addEventListener("close", () => src.forEach((s) => URL.revokeObjectURL(s)), { once: true });
  view.querySelector(".seg").onclick = (e) => {
    const b = e.target.closest("button[data-view]");
    if (!b) return;
    view.dataset.view = b.dataset.view;
    for (const item of view.querySelectorAll(".seg button")) item.classList.toggle("active", item === b);
  };
}
function restoreFigure(clean) {
  $("#modal").close();
  pendingPin = null;
  regionDraft = null;
  selected = [];
  scopeOrigin=null;
  focusChar = -1;
  activeVertex = 0;
  setMode("select");
  tab = "props";
  if (!clean && currentModels[active] !== openedModels[active])
    return commitModel(openedModels[active], JSON.parse(openedState[active]));
  act(() => {
    f.edits = E = clean ? {} : JSON.parse(openedState[active]);
  });
}
function confirmRestore() {
  return popup(
    "恢复本图",
    "<p>恢复到本次打开文件时的版本，保留当时的绘图数据、图层、坐标、标注和布局。其他图不受影响，操作可撤销。</p>" +
      '<div class="twobtn">' +
      button("confirmedreset", "恢复到打开时") +
      button("close", "取消") +
      "</div>" +
      '<details class="clearOverrides"><summary>其他恢复选项</summary><small>清除本图全部修改，包括打开文件时已有的样式覆盖和新增对象。预先排好的图可能会改变布局，保留当前数据。</small>' +
      button("cleanOverrides", "清除全部覆盖与新增对象") +
      "</details>",
  );
}
