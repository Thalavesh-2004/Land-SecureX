import mapboxgl from "mapbox-gl";
import MapboxDraw from "@mapbox/mapbox-gl-draw";
import { useEffect, useRef } from "react";
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css";

mapboxgl.accessToken =
  "your_token";

function App() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
      const getCenter = (coords) => {
 let x=0,y=0;
 coords.forEach(c=>{
  x+=c[0];
  y+=c[1];
 });
 return [x/coords.length,y/coords.length];
};

  // Load government lands from DB
  const loadGovLands = async () => {
    const res = await fetch("http://localhost:5000/govlands");
    const data = await res.json();
    
    data.forEach((l) => {
      const g = JSON.parse(l.geom);

      const srcId = `gov-${Date.now()}-${Math.random()}`;

      mapRef.current.addSource(srcId, {
        type: "geojson",
        data: {
          type: "Feature",
          geometry: g,
        },
      });

      mapRef.current.addLayer({
        id: `layer-${srcId}`,
        type: "fill",
        source: srcId,
        paint: {
          "fill-color": "#0000ff",
          "fill-opacity": 0.4,
        },
      });



      // Owner marker
      const center = getCenter(g.coordinates[0]);

new mapboxgl.Marker()
 .setLngLat(center)
 .setPopup(new mapboxgl.Popup().setHTML(l.owner_name || "Govt Land"))
 .addTo(mapRef.current);
    });
  };

//load the encroachment data from db
  const loadEncroachments = async () => {

 const res = await fetch("http://localhost:5000/encroachments");
 const data = await res.json();

 data.forEach(e=>{

  const g=JSON.parse(e.geom);

  const id=`enc-${Math.random()}`;

  mapRef.current.addSource(id,{
   type:"geojson",
   data:{type:"Feature",geometry:g}
  });

  mapRef.current.addLayer({
   id:`layer-${id}`,
   type:"fill",
   source:id,
   paint:{
    "fill-color":"#ff0000",
    "fill-opacity":0.5
   }
  });
 });
};


  useEffect(() => {
    mapRef.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/satellite-streets-v12",
      center: [80.27, 13.08],
      zoom: 10,
    });

    const draw = new MapboxDraw({
      displayControlsDefault: true,
    });

    mapRef.current.addControl(draw, "top-left");

    mapRef.current.on("load", () => {
 loadGovLands();
 loadEncroachments();
});

    // Handle polygon draw
    mapRef.current.on("draw.create", async (e) => {
      const coords = e.features[0].geometry.coordinates[0];

      const type = window.prompt("Type G for Government land, N for New land");

      if (type === "G") {
        const owner = prompt("Owner name");
        const phone = prompt("Phone");
        const email = prompt("Email");

        await fetch("http://localhost:5000/govland", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ coords, owner, phone, email }),
        });

        alert("Government land saved");

        loadGovLands();
      } else {
        const res = await fetch("http://localhost:5000/newland", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ coords }),
        });

        const data = await res.json();

        if (data.encroached) {
          alert(`🚨 ENCROACHMENT DETECTED
Encroachment Percentage: ${(data.area/data.gov_area*100).toFixed(1)} %`);

          const encId = `enc-${Date.now()}`;

          mapRef.current.addSource(encId, {
            type: "geojson",
            data: {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [coords],
              },
            },
          });

          mapRef.current.addLayer({
            id: `layer-${encId}`,
            type: "fill",
            source: encId,
            paint: {
              "fill-color": "#ff0000",
              "fill-opacity": 0.5,
            },
          });
        } else {
          alert("✅ No encroachment");
        }
      }
    });
  }, []);

  return <div ref={mapContainer} style={{ height: "100vh" }} />;
}

export default App;