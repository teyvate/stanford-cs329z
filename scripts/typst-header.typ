#set page(
  paper: "a4",
  margin: (top: 22mm, bottom: 22mm, left: 19mm, right: 19mm),
  header: context {
    if counter(page).get().first() > 1 [
      #set text(size: 8.5pt, fill: rgb("#666666"))
      Stanford CS329Z: Engineering AI Agents (Fall 2026)
      #h(1fr)
      中文课程书稿
      #v(-4pt)
      #line(length: 100%, stroke: 0.4pt + rgb("#dddddd"))
    ]
  },
  footer: context {
    if counter(page).get().first() > 1 [
      #set align(center)
      #set text(size: 8.5pt, fill: rgb("#666666"))
      #counter(page).display("1 / 1", both: true)
    ]
  },
)

#let sect = math.class("binary", "\u{2229}")

#set text(
  font: ("Noto Sans CJK SC", "DejaVu Sans"),
  size: 10pt,
  lang: "zh",
  region: "cn",
  fill: rgb("#1f2328"),
)

#set par(leading: 0.85em, spacing: 1.15em, justify: false)

#set list(indent: 1.2em, body-indent: 0.55em, spacing: 0.7em)
#set enum(indent: 1.2em, body-indent: 0.55em, spacing: 0.7em)

#show heading.where(level: 1): it => {
  set text(size: 19pt, weight: "bold", fill: rgb("#8c1515"))
  block(above: 0.8em, below: 1.1em, sticky: true)[
    #it
    #v(-4pt)
    #line(length: 100%, stroke: 0.8pt + rgb("#e5c7c7"))
  ]
}

#show heading.where(level: 2): it => {
  set text(size: 14.5pt, weight: "bold", fill: rgb("#1f2328"))
  block(above: 1.6em, below: 0.85em, sticky: true, it)
}

#show heading.where(level: 3): it => {
  set text(size: 12pt, weight: "bold", fill: rgb("#24292f"))
  block(above: 1.35em, below: 0.7em, sticky: true, it)
}

#show heading.where(level: 4): it => {
  set text(size: 10.8pt, weight: "bold", fill: rgb("#3b434b"))
  block(above: 1.1em, below: 0.55em, sticky: true, it)
}

#show link: set text(fill: rgb("#8c1515"))

#show raw.where(block: false): it => {
  box(
    fill: rgb("#f0f2f5"),
    inset: (x: 3.5pt, y: 1.5pt),
    outset: (y: 1.5pt),
    radius: 3pt,
    text(font: ("DejaVu Sans Mono", "Noto Sans Mono CJK SC"), size: 8.8pt, fill: rgb("#374151"), it),
  )
}

#show quote.where(block: true): it => {
  block(
    width: 100%,
    inset: (left: 10pt, right: 10pt, top: 7pt, bottom: 7pt),
    stroke: (left: 2.5pt + rgb("#8c1515")),
    fill: rgb("#f8f9fa"),
    radius: (right: 4pt),
    it.body,
  )
}

#show raw.where(block: true): it => {
  set text(font: ("DejaVu Sans Mono", "Noto Sans Mono CJK SC"), size: 8.5pt)
  block(
    width: 100%,
    inset: 9pt,
    fill: rgb("#f6f8fa"),
    stroke: 0.5pt + rgb("#d0d7de"),
    radius: 4pt,
    it,
  )
}

#show figure: it => {
  set align(center)
  block(breakable: false, above: 1em, below: 1em, it)
}

#show image: it => {
  box(
    stroke: 0.5pt + rgb("#d0d7de"),
    radius: 4pt,
    clip: true,
    it,
  )
}
