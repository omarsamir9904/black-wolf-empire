document.querySelectorAll(".map-country[data-cid]").forEach((node) => {
  node.onclick = () => {
    selectedCountryId = node.dataset.cid;
    selectedPlotIndex = 0;
    ensureCountryPlots(selectedCountryId);
    draw();
  };
});

const zoomInBtn = document.getElementById("zoomInBtn");
if (zoomInBtn) zoomInBtn.onclick = () => { mapZoom = Math.min(1.8, Number((mapZoom + 0.2).toFixed(1))); draw(); };

const zoomOutBtn = document.getElementById("zoomOutBtn");
if (zoomOutBtn) zoomOutBtn.onclick = () => { mapZoom = Math.max(1, Number((mapZoom - 0.2).toFixed(1))); draw(); };
