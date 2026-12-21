// One contract owns one account section (see contract-books.js). Most also own a station in the harbour
// office; the others render inside an existing desk. Optional voyage hooks run in
// catalogue order, with the contract as their receiver.
function index(registrations) {
  const contracts=Object.freeze([...registrations]);
  const stations=new Map(), sections=new Set();
  for (const contract of contracts) {
    const tab=contract.station?.tab, section=contract.section;
    if (stations.has(tab) || sections.has(section)) throw Error('Duplicate harbor station or account section: '+tab+'/'+section);
    if (tab) stations.set(tab,contract);
    sections.add(section);
  }
  return {contracts, stations,
    entries:Object.freeze(contracts.filter(contract=>contract.station)),
    voyages:contracts.filter(contract=>contract.update),
    checkpoints:contracts.filter(contract=>contract.checkpoint)};
}

// The list is read on first use: contract modules still import in a cycle, so
// some may not exist yet while the registry module itself is being evaluated.
export function createHarbourContracts(register) {
  let built;
  const read=()=>built ||= index(register());
  return {
    get entries() { return read().entries; },
    forTab(tab) { return read().stations.get(tab); },
    freightOffers(port) {
      return read().contracts.flatMap(contract=>contract.freightOffers?.(port) || []);
    },
    dueTabs(port) {
      return read().entries.filter(contract=>contract.dueAt?.(port)).map(contract=>contract.station.tab);
    },
    chartMarks() {
      return read().contracts.flatMap(contract=>contract.chartMarks?.() || []);
    },
    changeApproach(previous,next) {
      for (const contract of read().contracts) contract.changeApproach?.(previous,next);
    },
    get towing() { return read().contracts.some(contract=>contract.towing); },
    get sailing() { return read().contracts.some(contract=>contract.live); },
    init() {
      for (const contract of read().contracts) contract.init?.();
    },
    update(dt) {
      for (const contract of read().voyages) contract.update(dt);
    },
    checkpoint() {
      for (const contract of read().checkpoints) contract.checkpoint();
    }
  };
}
