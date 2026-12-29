const $ = (id) => document.getElementById(id);

let readings = [];
let levelChart;
let forecastChart;

function buildSampleData() {
  const values = [13.12,13.05,13.10,12.96,12.91,12.88,12.82,12.79,12.73,12.70,12.68,12.61,12.66,12.57,12.54,12.60,12.48,12.52,12.44,12.39,12.45,12.37,12.42,12.34,12.30,12.38,12.32,12.28,12.36,12.45];
  const now = new Date();
  readings = values.map((value, index) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (values.length - 1 - index));
    d.setHours(9, 0, 0, 0);
    return { timestamp: d, station_id: "DWLR-001", water_level_mbgl: value };
  });
}

function fmtDate(date) {
  return date.toLocaleString([], { year:"numeric", month:"short", day:"2-digit", hour:"2-digit", minute:"2-digit" });
}
function threshold() {
  const n = Number($("threshold").value);
  return Number.isFinite(n) && n > 0 ? n : 15;
}
function forecastValues() {
  const recent = readings.slice(-30);
  const n = recent.length;
  if (n < 2) return [];
  const xs = recent.map((_, i) => i);
  const ys = recent.map(r => r.water_level_mbgl);
  const meanX = xs.reduce((a,b)=>a+b,0)/n;
  const meanY = ys.reduce((a,b)=>a+b,0)/n;
  const numerator = xs.reduce((sum,x,i)=>sum+(x-meanX)*(ys[i]-meanY),0);
  const denominator = xs.reduce((sum,x)=>sum+(x-meanX)**2,0);
  const slope = denominator ? numerator/denominator : 0;
  const intercept = meanY - slope*meanX;
  return Array.from({length:7},(_,i)=>{
    const d = new Date(readings[readings.length-1].timestamp);
    d.setDate(d.getDate()+i+1);
    return {timestamp:d, water_level_mbgl:Math.max(0,Number((intercept+slope*(n+i)).toFixed(2)))};
  });
}
function updateDashboard() {
  const values = readings.map(r=>r.water_level_mbgl);
  const current = values[values.length-1];
  const previous = values.length > 1 ? values[values.length-2] : current;
  const change = current-previous;
  const avg = values.reduce((a,b)=>a+b,0)/values.length;
  const limit = threshold();
  const critical = current >= limit;
  $("currentValue").innerHTML = `${current.toFixed(2)} <small>m</small>`;
  $("changeValue").textContent = `${change >= 0 ? "+" : ""}${change.toFixed(2)} m vs previous reading`;
  $("averageValue").innerHTML = `${avg.toFixed(2)} <small>m</small>`;
  $("stationValue").textContent = $("station").value;
  $("statusValue").textContent = critical ? "CRITICAL" : "NORMAL";
  $("statusValue").className = critical ? "status-critical" : "status-normal";
  $("statusFoot").textContent = critical ? "Threshold reached or exceeded" : "Within configured threshold";
  $("lastUpdated").textContent = fmtDate(readings[readings.length-1].timestamp);
  $("direction").textContent = change > 0.02 ? "Depth increased" : change < -0.02 ? "Depth decreased" : "Almost stable";
  $("minimum").textContent = `${Math.min(...values).toFixed(2)} m`;
  $("maximum").textContent = `${Math.max(...values).toFixed(2)} m`;
  $("readingCount").textContent = values.length;
  $("alertBox").classList.toggle("warning",critical);
  $("alertTitle").textContent = critical ? "Threshold warning" : "No active warning";
  $("alertText").textContent = critical
    ? `Current depth (${current.toFixed(2)} m) is at or beyond the configured threshold (${limit.toFixed(2)} m). Verify locally.`
    : `Current reading is below the configured threshold of ${limit.toFixed(2)} m.`;
  renderCharts();
  renderTable();
}
function renderCharts() {
  const labels = readings.map(r=>r.timestamp.toLocaleDateString([], {month:"short",day:"numeric"}));
  const values = readings.map(r=>r.water_level_mbgl);
  const limit = threshold();
  if (levelChart) levelChart.destroy();
  levelChart = new Chart($("levelChart"), {
    type:"line",
    data:{labels,datasets:[
      {label:"Depth (m)",data:values,borderColor:"#3184dc",backgroundColor:"rgba(49,132,220,.10)",fill:true,tension:.32,pointRadius:2.5,pointBackgroundColor:"#3184dc"},
      {label:"Warning threshold",data:labels.map(()=>limit),borderColor:"#e36b6b",borderDash:[6,5],pointRadius:0,borderWidth:1.5}
    ]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:8,color:"#8794a4",font:{size:9}}},y:{title:{display:true,text:"Metres below ground level",color:"#8794a4",font:{size:9}},ticks:{color:"#8794a4",font:{size:9}},grid:{color:"#edf1f5"}}}}
  });
  const future = forecastValues();
  const forecastLabels = [...labels.slice(-8),...future.map(r=>r.timestamp.toLocaleDateString([], {month:"short",day:"numeric"}))];
  const historical = [...values.slice(-8),...Array(7).fill(null)];
  const predicted = [...Array(7).fill(null),values[values.length-1],...future.map(r=>r.water_level_mbgl)];
  if (forecastChart) forecastChart.destroy();
  forecastChart = new Chart($("forecastChart"),{
    type:"line",
    data:{labels:forecastLabels,datasets:[
      {label:"Observed",data:historical,borderColor:"#3184dc",backgroundColor:"transparent",tension:.25,pointRadius:2,spanGaps:false},
      {label:"Trend projection",data:predicted,borderColor:"#8a6bd1",borderDash:[5,4],backgroundColor:"transparent",tension:.25,pointRadius:2,spanGaps:false}
    ]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom",labels:{boxWidth:12,font:{size:9},color:"#718096"}}},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:10,color:"#8794a4",font:{size:9}}},y:{ticks:{color:"#8794a4",font:{size:9}},grid:{color:"#edf1f5"}}}}
  });
}
function renderTable() {
  const recent = [...readings].reverse().slice(0,12);
  $("recordsBody").innerHTML = recent.map(r=>{
    const critical = r.water_level_mbgl >= threshold();
    return `<tr><td>${fmtDate(r.timestamp)}</td><td>${escapeHtml(r.station_id)}</td><td>${r.water_level_mbgl.toFixed(2)} m</td><td class="table-status ${critical?"critical":""}">${critical?"WARNING":"NORMAL"}</td></tr>`;
  }).join("");
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function addReading() {
  const last = readings[readings.length-1];
  // Simulated sensor variation; this is not a physical sensor reading.
  const delta = (Math.random()-.42)*.35;
  const next = Math.max(.1,Number((last.water_level_mbgl+delta).toFixed(2)));
  readings.push({timestamp:new Date(),station_id:$("station").value,water_level_mbgl:next});
  updateDashboard();
}
function downloadCsv() {
  const rows = [["timestamp","station_id","water_level_mbgl"],...readings.map(r=>[r.timestamp.toISOString(),r.station_id,r.water_level_mbgl.toFixed(2)])];
  const csv = rows.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob = new Blob([csv],{type:"text/csv;charset=utf-8;"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download="dwlr_readings_export.csv"; a.click();
  URL.revokeObjectURL(url);
}
function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if(lines.length<2) throw new Error("CSV has no data rows.");
  const headers = lines[0].split(",").map(s=>s.trim().replace(/^"|"$/g,""));
  const ti = headers.indexOf("timestamp"), si = headers.indexOf("water_level_mbgl"), st = headers.indexOf("station_id");
  if(ti<0 || si<0) throw new Error("CSV must include timestamp and water_level_mbgl columns.");
  const parsed = lines.slice(1).map(line=>{
    const cols = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map(x=>x.replace(/,$/,"").replace(/^"|"$/g,"").replace(/""/g,'"')) || [];
    const date = new Date(cols[ti]); const level = Number(cols[si]);
    return {timestamp:date,station_id:st>=0?(cols[st]||"DWLR-001"):"DWLR-001",water_level_mbgl:level};
  }).filter(r=>!isNaN(r.timestamp.getTime()) && Number.isFinite(r.water_level_mbgl));
  if(!parsed.length) throw new Error("No valid readings found in CSV.");
  return parsed.sort((a,b)=>a.timestamp-b.timestamp);
}

$("simulateBtn").addEventListener("click",addReading);
$("threshold").addEventListener("input",updateDashboard);
$("station").addEventListener("change",()=>{readings.forEach(r=>r.station_id=$("station").value);updateDashboard();});
$("downloadBtn").addEventListener("click",downloadCsv);
$("downloadTop").addEventListener("click",downloadCsv);
$("csvFile").addEventListener("change",async e=>{
  const file=e.target.files[0]; if(!file)return;
  try{readings=parseCsv(await file.text());$("station").value=readings[readings.length-1].station_id;updateDashboard();alert("CSV readings loaded successfully.");}
  catch(err){alert("Could not load CSV: "+err.message);}
  e.target.value="";
});
buildSampleData();
updateDashboard();
