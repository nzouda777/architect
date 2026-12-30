/** Ce que le petit script garde pour les formulaires. */
export interface Gestes {
  /** Formulaire envoyé trop tôt, et son bouton. */
  attend: { form: HTMLFormElement; bouton: HTMLElement | null } | null;
  /** Texte et listes changés trop tôt. En prenant la page, React remet les zones de texte et les listes à leur première valeur. */
  saisies: Map<EventTarget, string>;
  /** Choix touchés trop tôt (case, interrupteur, options), dans l'ordre. */
  choix: HTMLElement[];
  /** Formulaires dont React s'occupe déjà. */
  prets: WeakSet<HTMLFormElement>;
  fini(): void;
}
declare global {
  interface Window {
    __gestes?: Gestes;
  }
}

/**
 * Lu par le navigateur avant React : il ne connaît que ce texte. Un envoi trop tôt est retenu, la personne le voit écrit,
 * et `Formulaire` le rejoue dès qu'il est prêt, après les choix touchés entre-temps : jamais un envoi avec l'ancien choix.
 * Après quinze secondes, l'envoi est abandonné et le message dit que rien n'est parti.
 */
export const scriptGestes = (c: { classe: string; attente: string; tard: string }): string =>
  `(function(c){
var note=null,minuterie=0;
function dire(t){if(!note){note=document.createElement("div");note.className=c.classe;note.setAttribute("role","status");document.body.appendChild(note)}note.textContent=t}
var g=window.__gestes={attend:null,choix:[],saisies:new Map(),prets:new WeakSet(),fini:function(){clearTimeout(minuterie);if(note)note.remove();note=null;oublier()}};
function oublier(){if(g.attend&&g.attend.bouton)g.attend.bouton.removeAttribute("aria-busy");g.attend=null}
document.addEventListener("click",function(e){
var b=e.target.closest&&e.target.closest("button[role=checkbox],button[role=switch],button[aria-pressed]"),f=b&&b.closest("form[data-geste]");
if(f&&!g.prets.has(f))g.choix.push(b);
},true);
document.addEventListener("input",function(e){
var x=e.target,f=x.form;
if(f&&f.hasAttribute("data-geste")&&!g.prets.has(f)&&x.type!=="file")g.saisies.set(x,x.value);
},true);
document.addEventListener("submit",function(e){
var f=e.target;
if(!f.hasAttribute("data-geste")||g.prets.has(f))return;
e.preventDefault();e.stopImmediatePropagation();
g.fini();g.attend={form:f,bouton:e.submitter||null};
if(e.submitter)e.submitter.setAttribute("aria-busy","true");
dire(c.attente);minuterie=setTimeout(function(){oublier();dire(c.tard)},15000);
},true)})(${JSON.stringify(c).replaceAll("<", "\\u003c")})`;

const auTourSuivant = () => new Promise<void>((suite) => setTimeout(suite));
/** Un choix à la fois : le suivant doit voir ce que le précédent a changé. */
export async function rejouerChoix(form: HTMLFormElement, g: Gestes): Promise<void> {
  const choix = g.choix.filter((b) => form.contains(b));
  g.choix = g.choix.filter((b) => !choix.includes(b));
  for (const b of choix) {
    await auTourSuivant();
    if (b.isConnected) b.click();
  }
  await auTourSuivant();
}

type Saisie = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const estSaisie = (x: Element): x is Saisie => x instanceof HTMLInputElement || x instanceof HTMLTextAreaElement || x instanceof HTMLSelectElement;
/** Ce que le navigateur a rempli sans événement (retour en arrière, mot de passe gardé) se voit à l'écart avec la première valeur. */
const remplie = (x: Saisie): string | undefined =>
  !(x instanceof HTMLSelectElement) && x.type !== "hidden" && x.type !== "file" && x.value !== x.defaultValue ? x.value : undefined;

/** Ce qui a été tapé avant React n'est pas dans son état : on le lui redit, comme une frappe. */
export function rejouerSaisies(form: HTMLFormElement, g: Gestes): void {
  for (const x of form.elements) {
    if (!estSaisie(x)) continue;
    if (x.type === "file") {
      if (x instanceof HTMLInputElement && x.files?.length) x.dispatchEvent(new Event("change", { bubbles: true }));
      continue;
    }
    const tape = g.saisies.get(x) ?? remplie(x);
    g.saisies.delete(x);
    if (tape === undefined) continue;
    if (x instanceof HTMLSelectElement) {
      x.value = tape;
      x.dispatchEvent(new Event("change", { bubbles: true }));
      continue;
    }
    // React ignore un événement si la valeur n'a pas changé depuis sa dernière lecture : il voit d'abord un autre texte.
    x.value = tape ? "" : " ";
    Object.getOwnPropertyDescriptor(x instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")?.set?.call(x, tape);
    x.dispatchEvent(new Event("input", { bubbles: true }));
  }
}
