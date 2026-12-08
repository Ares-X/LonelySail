// One contract owns one account section. Most also own a station in the harbour
// office; the others render inside an existing desk. Optional voyage hooks run in catalogue order, with the contract as their receiver.
export function createHarbourContracts(registrations) {
  const contracts=Object.freeze([...registrations]);
  const stations=new Map(), sections=new Set();
  for (const contract of contracts) {
    const tab=contract.station?.tab, section=contract.section;
    if (stations.has(tab) || sections.has(section)) throw Error('重复的港务页签或存档分节：'+tab+'/'+section);
    if (tab) stations.set(tab,contract);
    sections.add(section);
  }
  const voyages=contracts.filter(contract=>contract.update);
  const checkpoints=contracts.filter(contract=>contract.checkpoint);
  return {
    entries:Object.freeze(contracts.filter(contract=>contract.station)),
    forTab(tab) { return stations.get(tab); },
    addSections(account) {
      for (const contract of contracts) {
        if (Object.hasOwn(account,contract.section)) throw Error('重复的港务存档分节：'+contract.section);
        account[contract.section]=contract.fresh();
      }
      return account;
    },
    validate(account) {
      for (const contract of contracts) contract.validate?.(account[contract.section]);
    },
    releaseOwners(account,archiveId) {
      for (const contract of contracts) {
        const active=account[contract.section]?.active;
        if (active?.owner) active.owner=archiveId;
      }
    },
    chartMarks() {
      return contracts.flatMap(contract=>contract.chartMarks?.() || []);
    },
    changeApproach(previous,next) {
      for (const contract of contracts) contract.changeApproach?.(previous,next);
    },
    get towing() { return contracts.some(contract=>contract.towing); },
    get sailing() { return contracts.some(contract=>contract.live); },
    init() {
      for (const contract of contracts) contract.init?.();
    },
    update(dt) {
      for (const contract of voyages) contract.update(dt);
    },
    checkpoint() {
      for (const contract of checkpoints) contract.checkpoint();
    }
  };
}
