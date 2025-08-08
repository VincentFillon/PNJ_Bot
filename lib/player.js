export class Player {
  constructor(name, race, sex, classe, age, appearance, demeanor, reputation, notable_items) {
    this.name = name;
    this.race = race;
    this.sex = sex;
    this.classe = classe;
    this.age = age;
    this.appearance = appearance;
    this.demeanor = demeanor;
    this.reputation = reputation;
    this.notable_items = notable_items;
  }

  getDescription() {
    let description = `${this.name}, un${this.sex === 'F' ? 'e' : ''} ${this.race?.toLowerCase() || 'être étrange'} ${this.classe?.toLowerCase() || ''}`;
    if (this.age) description += ` de ${this.age} ans`;
    description += ',';

    const traits = [];

    if (this.appearance) traits.push(this.appearance);
    if (this.notable_items) traits.push(`porte ${this.notable_items.toLowerCase()}`);
    if (this.demeanor) traits.push(`semble ${this.demeanor.toLowerCase()}`);

    if (this.reputation && this.reputation.toLowerCase() !== 'inconnue') {
      traits.push(`est ${this.reputation.toLowerCase()}`);
    }

    if (traits.length > 0) {
      description += ' ' + traits.join(', ');
    }

    if (!description.endsWith('.')) description += '.';
    return description;
  }
}
