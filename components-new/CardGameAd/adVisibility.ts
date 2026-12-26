// Honor cosmetic blockers before creating a slot. Probe nodes are temporary
// and must not leave duplicate IDs in the document across client navigation.
export function canDisplayAds() {
  const container = document.createElement("div");
  container.setAttribute("aria-hidden", "true");
  container.style.cssText =
    "position:absolute;width:1px;height:1px;overflow:hidden;pointer-events:none";
  const nodes = ["AdHeader", "AdContainer", "AD_Top", "homead", "ad-lead"].map(
    (id) => {
      const probe = document.createElement("div");
      probe.id = id;
      container.append(probe);
      return probe;
    }
  );
  try {
    document.body.append(container);
    return nodes.every((node) => node.offsetParent !== null);
  } finally {
    container.remove();
  }
}
