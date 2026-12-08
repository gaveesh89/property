export const sections = {
  privacy: {
    title: 'Privacy', draft: true,
    paragraphs: ["Use made-up details only in this preview. We will publish the full privacy notice before live registration opens.", "Your landlord will only hear from us if you ask us to contact them."]
  },
  terms: {
    title: 'Terms', draft: true,
    paragraphs: ["We will publish the terms here before registration opens.", "This is general information, not advice."]
  },
  'how-we-earn': {
    title: 'How we earn',
    paragraphs: ["Joining is free. Stay & Own does not charge you to register. If we would earn money from a step you take, we will tell you how much and who pays before you take it."]
  },
  contact: {
    title: 'Contact', draft: true,
    paragraphs: ["We will publish a contact address here before registration opens."]
  }
} satisfies Record<string, { title: string; paragraphs: string[]; draft?: boolean }>;
