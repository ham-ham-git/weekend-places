"use strict";

const message = document.querySelector("#app-message");
const regionPicker = document.querySelector("#region-picker");
const regionOptions = document.querySelector("#region-options");
const results = document.querySelector("#results");
const resultsTitle = document.querySelector("#results-title");
const placeCount = document.querySelector("#place-count");
const announcement = document.querySelector("#results-announcement");
const resultsContent = document.querySelector("#results-content");
const placeList = document.querySelector("#place-list");
const emptyRegion = document.querySelector("#empty-region");
const placeTemplate = document.querySelector("#place-template");
const travelMap = new TravelMap(document.querySelector("#travel-map"), selectPlace);

async function loadPlaces() {
  // Chromium restricts fetch() between local files, so direct opens use the generated snapshot.
  if (window.location.protocol === "file:") {
    return JSON.parse(document.querySelector("#places-data").textContent);
  }

  const response = await fetch("data/places.json");
  if (!response.ok) throw new Error(`Unable to load places (${response.status})`);
  return response.json();
}

function createRegionOption(region, checked) {
  const label = document.createElement("label");
  label.className = "region-option";

  const radio = document.createElement("input");
  radio.className = "visually-hidden";
  radio.type = "radio";
  radio.name = "region";
  radio.value = region;
  radio.checked = checked;

  const text = document.createElement("span");
  text.textContent = region;
  label.append(radio, text);
  return label;
}

function createPlaceCard(place, index) {
  const card = placeTemplate.content.cloneNode(true);
  card.querySelector(".place-kind").textContent = place.kind;
  card.querySelector(".place-name").textContent = place.name;
  card.querySelector(".place-description").textContent = place.desc;

  const marker = card.querySelector(".card-marker");
  const mapButton = card.querySelector(".card-map-button");
  if (hasLocation(place)) {
    marker.textContent = index + 1;
    mapButton.setAttribute("aria-label", `${place.name} 지도에서 보기`);
    mapButton.addEventListener("click", () => {
      selectPlace(index);
      travelMap.reveal(index);
    });
  } else {
    marker.hidden = true;
    mapButton.hidden = true;
  }

  const link = card.querySelector(".source-link");
  if (typeof place.source === "string" && /^https?:\/\//i.test(place.source)) {
    link.href = place.source;
    link.setAttribute("aria-label", `${place.name} 출처 보기 (새 탭)`);
  } else {
    link.remove();
  }
  return card;
}

function selectPlace(index) {
  travelMap.select(index);
  Array.from(placeList.children).forEach((card, cardIndex) => {
    const selected = cardIndex === index;
    card.classList.toggle("is-selected", selected);
    card.querySelector(".card-map-button").setAttribute("aria-pressed", String(selected));
  });
}

function renderRegion(region, places) {
  const matches = places.filter((place) => place.region === region);
  resultsTitle.textContent = `${region} 추천 여행지`;
  placeCount.textContent = `${matches.length}곳`;
  placeList.replaceChildren(...matches.map(createPlaceCard));
  placeList.hidden = matches.length === 0;
  emptyRegion.hidden = matches.length !== 0;
  travelMap.showRegion(region, matches);
  resultsContent.classList.toggle("has-map", !travelMap.panel.hidden);
  announcement.textContent = `${region} 추천 여행지 ${matches.length}곳`;
}

async function init() {
  try {
    const { regions, places } = await loadPlaces();
    if (!Array.isArray(regions) || regions.length === 0 || !Array.isArray(places)) {
      throw new Error("Expected regions and places arrays");
    }

    regionOptions.replaceChildren(...regions.map((region, index) => createRegionOption(region, index === 0)));
    regionPicker.addEventListener("change", (event) => renderRegion(event.target.value, places));
    renderRegion(regions[0], places);
    message.hidden = true;
    regionPicker.hidden = false;
    results.hidden = false;
  } catch (error) {
    console.error(error);
    message.textContent = "여행지를 불러오지 못했어요. 잠시 후 다시 열어 주세요.";
  }
}

init();
