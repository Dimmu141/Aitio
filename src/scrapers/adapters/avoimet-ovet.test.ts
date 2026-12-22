import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { baseTitle, CALENDAR_URL, creditsFromLine, detailFromCalendar, parseDetail, parseEvents, parseList } from "./avoimet-ovet";

const fixture = (name: string) => readFileSync(`fixtures/avoimet-ovet/${name}`, "utf8");
const pages = [parseEvents(fixture("events-page-1.json")), parseEvents(fixture("events-page-2.json"))];
const events = pages.flatMap((page) => page.events);
const list = parseList(events);
const ref = (externalId: string) => {
  const found = list.find((item) => item.externalId === externalId);
  if (!found) throw new Error(`${externalId} not in the list`);
  return found;
};
/** A production from an earlier season: its page is still worth parsing, its dates are gone. */
const pastRef = (externalId: string) => ({ externalId, title: externalId, url: `https://www.avoimetovet.fi/${externalId}/`, isVisiting: false });

describe("Avoimet Ovet events and list", () => {
  it("reads every upcoming event with its year, in Helsinki time", () => {
    expect(pages.map((page) => page.pages)).toEqual([2, 2]);
    expect(events).toHaveLength(73);
    expect(events[0]).toEqual({
      title: "Sutela & Salminen: Tunti Stand Uppia (K18)",
      startsAt: new Date("2027-01-12T16:00:00Z"), // ti 12.1.2027 18.00
      page: null,
      ticketUrl: expect.stringMatching(/^https:\/\/www\.lippu\.fi\/artist\/sutela-ja-salminen\//),
      visiting: true,
    });
  });

  it("fails loudly when the API stops returning events", () => {
    expect(() => parseEvents('{"code":"rest_no_route"}')).toThrow("no event list");
  });

  it.each([
    ["Soteorpo ENSI-ILTA", "Soteorpo"],
    ["Soteorpo (Näytelmä tutuksi klo 15)", "Soteorpo"],
    ["Kuiskaaja ENNAKKO (anniskelunäytäntö K18)", "Kuiskaaja"],
    ["Kuiskaaja (anniskelunäytäntö K18) VIIMEINEN NÄYTÄNTÖ", "Kuiskaaja"],
    ["Kuiskaaja + Tekijät tutuiksi -keskustelu (anniskelutilaisuuksia K18)", "Kuiskaaja"],
    ["Kuiskaaja + Näytelmä tutuksi -keskustelu (K18)", "Kuiskaaja"],
  ])("strips the notes from %s", (title, expected) => {
    expect(baseTitle(title)).toBe(expected);
  });

  it("lists one production per page whatever the link's case or host, and guest nights by title", () => {
    expect(list.map((item) => item.externalId).sort()).toEqual([
      "anna-rimpela-ja-maarit-poussa-stand-up",
      "carola",
      "heikki-vilja-ja-mikko-vaismaa-stand-up",
      "kuiskaaja",
      "maailman-onnellisin-mies",
      "magdag",
      "suloiset-talvipaivat-olivat-yhta-janiksen-turkkia",
      "sutela-ja-salminen-tunti-stand-uppia",
    ]);
    expect(ref("carola")).toEqual({
      externalId: "carola",
      title: "Carola – kielletyt leikit",
      url: "https://www.avoimetovet.fi/carola/",
      isVisiting: true,
    });
  });

  it("goes by the majority when single events are filed in the wrong category", () => {
    expect(ref("kuiskaaja").isVisiting).toBe(false);
    expect(ref("magdag").isVisiting).toBe(false);
    expect(ref("sutela-ja-salminen-tunti-stand-uppia")).toMatchObject({ url: CALENDAR_URL, isVisiting: true });
  });
});

describe("Avoimet Ovet production page", () => {
  const kuiskaaja = parseDetail(fixture("production-kuiskaaja.html"), ref("kuiskaaja"), events);
  const soteorpo = parseDetail(fixture("production-soteorpo.html"), pastRef("soteorpo"), events);

  it("takes the schedule from the events, with the premiere and ticket links", () => {
    expect(kuiskaaja.performances).toHaveLength(19);
    expect(kuiskaaja.performances[0]).toEqual({
      startsAt: new Date("2027-02-08T16:30:00Z"),
      stage: "Teatteri Avoimet Ovet",
      ticketUrl: "https://www.lippu.fi/artist/teatteri-avoimet-ovet/kuiskaaja-4274220/",
    });
    expect(kuiskaaja).toMatchObject({
      title: "Kuiskaaja",
      premiereDate: new Date("2027-02-09T00:00:00Z"),
      runEnd: new Date("2027-04-02T11:00:00Z"),
      performancesPartial: false,
    });
    expect(kuiskaaja.credits.map((credit) => credit.name)).toContain("Niina Hosiasluoma");
  });

  it("keeps the calendar's fuller title, and the running time without its label", () => {
    const carola = parseDetail(fixture("production-carola.html"), ref("carola"), events);
    expect(carola.title).toBe("Carola – kielletyt leikit");
    expect(carola.durationText).toBe("1 h 45 min sis. väliajan");
  });

  it("reads facts and the outbound ticket link", () => {
    expect(soteorpo).toMatchObject({
      title: "Soteorpo",
      durationText: "n. 2 h 10 min sis. väliajan",
      ticketUrl: "https://www.lippu.fi/artist/teatteri-avoimet-ovet/soteorpo-4149045/",
      languages: ["fi"],
      criticReviews: [],
    });
  });

  it("reads 'role <strong>Name</strong>' lines, not bold names in body text", () => {
    expect(soteorpo.credits.map((credit) => [credit.name, credit.roles])).toEqual([
      ["Ella Pyhältö", ["CAST"]],
      ["Heikki Kujanpää", ["CAST"]],
      ["Minna Lindgren", ["WRITER"]],
      ["Hanna Kirjavainen", ["DIRECTOR", "ADAPTATION"]],
      ["Suvi Saari", ["DESIGNER"]],
      ["Saija Raskulla", ["DESIGNER"]],
      ["Janne Saarinen", ["DESIGNER"]],
      ["Satu Lankinen", ["DESIGNER"]],
      ["Hanna Kirjavainen", ["DESIGNER"]],
      ["Satu Lankinen", ["OTHER"]],
    ]);
  });

  it("skips producers and press lines", () => {
    expect(creditsFromLine("tuotanto <strong>Teatteri Avoimet Ovet</strong>")).toEqual([]);
    expect(creditsFromLine("PR <strong>Elisabet Kedziora </strong>&amp;<strong> Andréa Arlid</strong>")).toEqual([]);
    expect(creditsFromLine("<strong>Kesto</strong> n. 2 h")).toEqual([]);
  });

  it("keeps the WordPress title's dash for a two-line heading", () => {
    const magda = parseDetail(fixture("production-magdag.html"), ref("magdag"), events);
    expect(magda.title).toBe("Magda G – Valtakunnan äiti");
    expect(magda.performances).toHaveLength(6);
    expect(magda.runStart).toEqual(new Date("2027-04-10T13:00:00Z"));
    expect(magda.credits.map((credit) => [credit.name, credit.roles])).toEqual([
      ["Anna-Elina Lyytikäinen", ["DIRECTOR"]],
      ["Veera Tyhtilä", ["WRITER"]],
      ["Marika Heiskanen", ["CAST"]],
      ["Sanna Salmenkallio", ["DESIGNER"]],
    ]);
  });

  it("reads the stated language and bilingual role labels", () => {
    const kullervo = parseDetail(fixture("production-kullervo.html"), pastRef("kullervo"), events);
    expect(kullervo.languages.sort()).toEqual(["fi", "sv"]);
    expect(kullervo.durationText).toBe("n. 50 minuuttia, ei väliaikaa");
    expect(kullervo.credits.find((credit) => credit.roleText === "ohjaus / regi")?.name).toBe("Antti Silvennoinen");
    expect(kullervo.credits.filter((credit) => credit.roles.includes("CAST"))).toHaveLength(5);
  });

  it("treats 'Näyttelijät' as cast and a child's voice as cast, not sound design", () => {
    const aurinko = parseDetail(fixture("production-aurinkokuninkaani.html"), pastRef("aurinkokuninkaani"), events);
    const cast = aurinko.credits.filter((credit) => credit.roles.includes("CAST")).map((credit) => credit.name);
    expect(cast).toEqual(["Emmi Nieminen", "Emma-Sofia Hautala", "Hannes Kulmala-Rantala"]);
  });
});

describe("Avoimet Ovet guest nights", () => {
  it("builds the detail from the events alone, with the ticket link as a link", () => {
    const detail = detailFromCalendar(ref("heikki-vilja-ja-mikko-vaismaa-stand-up"), events);
    expect(detail.performances).toHaveLength(8);
    expect(detail.performances[0].startsAt).toEqual(new Date("2027-04-20T15:00:00Z"));
    expect(detail.ticketUrl).toBe("https://www.lippu.fi/artist/heikkiviljajamikkovaismaa/");
    expect(detail.credits).toEqual([]);
  });
});
