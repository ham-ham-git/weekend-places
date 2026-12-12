"use strict";

const boundaryKeys = new Map([
  ["서울", "seoul"],
  ["부산", "busan"],
  ["강릉", "gangneung"],
  ["충청남도 논산시", "nonsan"],
]);

const pinOffsets = [
  [0, 0],
  [0, -43], [43, 0], [0, 43], [-43, 0],
  [35, -35], [35, 35], [-35, 35], [-35, -35],
  [0, -86], [86, 0], [0, 86], [-86, 0],
];

function hasLocation({ lat, lng }) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
}

function fitProjection(locations, width, height) {
  const bounds = { south: 90, north: -90, west: 180, east: -180 };
  for (const { place } of locations) {
    bounds.south = Math.min(bounds.south, place.lat);
    bounds.north = Math.max(bounds.north, place.lat);
    bounds.west = Math.min(bounds.west, place.lng);
    bounds.east = Math.max(bounds.east, place.lng);
  }

  const centerLat = (bounds.south + bounds.north) / 2;
  const centerLng = (bounds.west + bounds.east) / 2;
  const longitudeFactor = Math.max(0.01, Math.cos(centerLat * Math.PI / 180));
  const padding = Math.min(58, width / 5, height / 5);
  const spanLng = Math.max(0.036, bounds.east - bounds.west) * longitudeFactor;
  const spanLat = Math.max(0.036, bounds.north - bounds.south);
  const scale = Math.min((width - padding * 2) / spanLng, (height - padding * 2) / spanLat);

  return (lng, lat) => ({
    x: width / 2 + (lng - centerLng) * longitudeFactor * scale,
    y: height / 2 - (lat - centerLat) * scale,
  });
}

function pinPosition(anchor, placed, width, height) {
  // Keep clustered pins usable while a line connects each displaced pin to its coordinates.
  for (const [dx, dy] of pinOffsets) {
    const x = anchor.x + dx;
    const y = anchor.y + dy;
    const fits = x >= 23 && x <= width - 23 && y >= 23 && y <= height - 23;
    if (fits && placed.every((pin) => Math.hypot(pin.x - x, pin.y - y) >= 39)) {
      return { x, y, displaced: dx !== 0 || dy !== 0 };
    }
  }
  return anchor;
}

function paintBoundaries(context, polygons, project) {
  for (const polygon of polygons) {
    context.beginPath();
    for (const ring of polygon) {
      for (const [index, [lng, lat]] of ring.entries()) {
        const { x, y } = project(lng, lat);
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
    }
    context.fill("evenodd");
    context.stroke();
  }
}

class TravelMap {
  constructor(panel, onSelect) {
    this.panel = panel;
    this.onSelect = onSelect;
    this.frame = panel.querySelector(".map-frame");
    this.canvas = panel.querySelector(".map-canvas");
    this.context = this.canvas.getContext("2d");
    this.pinLayer = panel.querySelector(".map-pins");
    this.hint = panel.querySelector(".map-hint");
    this.mapPlace = panel.querySelector(".map-place");
    this.link = panel.querySelector(".map-link");
    this.credit = panel.querySelector(".map-credit");
    this.locations = [];
    this.polygons = [];
    new ResizeObserver(() => this.draw()).observe(this.frame);
  }

  showRegion(region, places) {
    this.locations = places.flatMap((place, index) => {
      if (!hasLocation(place)) return [];
      const button = document.createElement("button");
      button.className = "map-pin";
      button.type = "button";
      button.textContent = index + 1;
      button.setAttribute("aria-label", `${index + 1}. ${place.name}`);
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => this.onSelect(index));
      return [{ place, index, button }];
    });
    this.pinLayer.replaceChildren(...this.locations.map(({ button }) => button));
    this.polygons = regionBoundaries[boundaryKeys.get(region)] ?? [];
    this.credit.hidden = this.polygons.length === 0;
    this.panel.hidden = this.locations.length === 0;
    this.hint.hidden = false;
    this.mapPlace.textContent = "";
    this.link.hidden = true;
    this.draw();
  }

  select(index) {
    for (const location of this.locations) {
      location.button.setAttribute("aria-pressed", String(location.index === index));
    }
    const selected = this.locations.find((location) => location.index === index);
    if (!selected) return;

    const { name, lat, lng } = selected.place;
    this.hint.hidden = true;
    this.mapPlace.textContent = `${index + 1}. ${name}`;
    this.link.href = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
    this.link.setAttribute("aria-label", `${name} 상세 지도 (새 탭)`);
    this.link.hidden = false;
  }

  reveal(index) {
    const location = this.locations.find((item) => item.index === index);
    this.panel.scrollIntoView({ block: "nearest" });
    location?.button.focus({ preventScroll: true });
  }

  draw() {
    const { clientWidth: width, clientHeight: height } = this.frame;
    if (this.locations.length === 0 || !width || !height) return;

    const density = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * density);
    this.canvas.height = Math.round(height * density);
    const context = this.context;
    context.setTransform(density, 0, 0, density, 0, 0);
    const colors = getComputedStyle(this.panel);
    const project = fitProjection(this.locations, width, height);

    const backdrop = this.polygons.length > 0 ? "--map-water" : "--map-land";
    context.fillStyle = colors.getPropertyValue(backdrop);
    context.fillRect(0, 0, width, height);
    context.fillStyle = colors.getPropertyValue("--map-land");
    context.strokeStyle = colors.getPropertyValue("--map-boundary");
    paintBoundaries(context, this.polygons, project);

    const placed = [];
    context.strokeStyle = colors.getPropertyValue("--accent");
    context.fillStyle = context.strokeStyle;
    for (const { place, button } of this.locations) {
      const anchor = project(place.lng, place.lat);
      const position = pinPosition(anchor, placed, width, height);
      placed.push(position);
      button.style.left = `${position.x}px`;
      button.style.top = `${position.y}px`;
      if (!position.displaced) continue;

      context.beginPath();
      context.moveTo(anchor.x, anchor.y);
      context.lineTo(position.x, position.y);
      context.stroke();
      context.beginPath();
      context.arc(anchor.x, anchor.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
  }
}
