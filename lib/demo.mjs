const time = "2026-10-14T12:00:00Z";
function demoDoc(key, name, version, title, population, categories, values, color, location, extra = {}) {
  const section = {
    id: `demo-section-${key}`, title, text: `${title}\n${population}\n${categories.map((c, i) => `${c}: ${values[i] === null ? "not labeled" : values[i] + "%"}`).join("\n")}\nSource: Research team. Fieldwork September 2026.`,
    location, number: Number(location.match(/\d+/)?.[0]) || 1,
    context: { population, footnotes: `${population}. Base: n=384. Multiple responses permitted.`, dateRange: "September 2026" },
    visualTags: [color === "#7754bd" ? "purple" : color === "#318b7c" ? "green" : "blue", "bar chart"],
    preview: { type: "chart", color, categories, values },
    elements: [{ id: `demo-chart-${key}`, kind: "chart", title, rows: categories.map((c, i) => ({ category: c, value: values[i], unit: "percent", needsReview: values[i] === null })) }],
  };
  return { id: `demo-doc-${key}`, name, family: name.replace(/draft.*|final.*/i, ""), version, kind: "pptx", source: "demo", sourceUrl: "", fingerprint: `synthetic-${key}`, createdAt: time, tags: ["Retail", "Consumer research", "2026"], demo: true, sections: [section], ...extra };
}
function documentExample(key,name,title,body,rows=[],context={}){
  const location=name.endsWith('.pdf')?'Page 1':'Body paragraphs 1-4';
  return {id:`demo-doc-${key}`,name,family:name,version:'Sample v1',kind:name.endsWith('.docx')?'docx':'pdf',source:'demo',demo:true,sourceUrl:'',fingerprint:`synthetic-${key}`,createdAt:time,tags:['Synthetic example'],sections:[{id:`demo-section-${key}`,number:1,title,text:`${title}\n${body}`,location,context,elements:rows.length?[{id:`demo-fields-${key}`,kind:'table',title,rows:rows.map(r=>({...r,needsReview:true}))}]:[],visualTags:[],preview:{type:'text'}}]};
}
export const DEMO_DOCUMENTS = [
  demoDoc("downtown", "Downtown Shopping Study.pptx", "Draft 2", "Why weekend shoppers skip downtown", "Weekend shoppers only", ["Parking difficulty", "Too crowded", "Limited opening hours", "Prefer shopping online"], [42, 31, 24, null], "#7754bd", "Slide 14"),
  demoDoc("loyalty", "Retail Loyalty Tracker.pptx", "Final", "What brings shoppers back?", "Loyalty program members", ["Relevant rewards", "Better prices", "Convenient locations", "Personal service"], [68, 54, 39, 28], "#318b7c", "Slide 8", { tags: ["Retail", "Loyalty", "2026"] }),
  demoDoc("brand", "Brand Health — Autumn Wave.pptx", "Final", "A familiar name, a stronger connection", "All respondents, aged 18–64", ["Brand awareness", "Consideration", "Preference", "Recent purchase"], [81, 62, 46, 35], "#5e81c9", "Slide 22", { tags: ["Brand health", "Tracking", "2026"] }),
  demoDoc("journey", "The Connected Shopper.pdf", "Published", "Where the shopping journey begins", "Shoppers who bought in the past month", ["Search engines", "Retailer websites", "Social media", "In store"], [58, 47, 36, 29], "#ba8247", "Page 6", { kind: "pdf", tags: ["Journey", "Digital", "2026"] }),
  demoDoc("weekdays", "Downtown Shopping Study.pptx", "Final", "Weekday visitors want more convenience", "Weekday shoppers only", ["Parking difficulty", "Travel time", "Store choice", "Opening hours"], [26, 38, 22, 19], "#7754bd", "Slide 11", { createdAt: "2026-10-20T12:00:00Z" }),
  demoDoc("pricing", "Category Price Monitor.xlsx", "October", "How shoppers feel about prices", "Grocery shoppers, last four weeks", ["Prices increased", "Changed brands", "Bought less", "Used promotions"], [76, 43, 37, 61], "#7f7299", "Sheet: Summary · A1:E5", { kind: "xlsx", tags: ["Pricing", "Tracker", "2026"] }),
  documentExample('contract','Sample Services Agreement.docx','Contract renewal terms','Client: Acme Example Ltd.\nThe agreement renews for one year unless either party gives 30 days written notice.\nRenewal date: 2027-01-15\nNote: Renewal is subject to written pricing confirmation.',[],{scope:'Client: Acme Example Ltd.',footnotes:'Note: Renewal is subject to written pricing confirmation.'}),
  documentExample('invoice','Sample Invoice.pdf','Invoice total and due date','Invoice: INV-1042\nTotal due: USD 1250\nDue date: 2026-12-15\nNote: Tax is included.',[
    {category:'Total due',value:1250,valueType:'number',unit:'USD'},
    {category:'Due date',value:'2026-12-15',valueType:'date',unit:''},
  ],{scope:'Invoice: INV-1042',footnotes:'Note: Tax is included.'}),
  documentExample('project','Sample Project Notes.docx','Project decisions and next steps','Project: Atlas example\nDecision: Launch the pilot with five clients.\nOwner: Maya Chen\nNext review: 2026-12-10\nNote: Expansion depends on pilot feedback.',[],{scope:'Project: Atlas example',footnotes:'Note: Expansion depends on pilot feedback.'}),
];

