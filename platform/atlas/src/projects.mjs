// Реестр проектов. Запись в действующие продукты закрыта на уровне данных.
export const projects = [
  {
    id: "atom",
    name: "ATOM",
    domain: "atoq.ru",
    status: "parking",
    writable: true,
    critical: false,
    note: "Коммерческая платформа. Домен на парковке Reg.ru, сайт не опубликован.",
  },
  {
    id: "atlas",
    name: "ATLAS",
    domain: "atzi.ru",
    status: "parking",
    writable: true,
    critical: false,
    note: "Технологическое и корпоративное направление. Домен на парковке Reg.ru.",
  },
  {
    id: "skupka24",
    name: "Скупка24",
    domain: "skypka24.com",
    status: "production",
    writable: false,
    critical: true,
    note: "Действующий магазин. Задачи ATOM и ATLAS не изменяют его файлы, базу и DNS.",
  },
  {
    id: "crm",
    name: "CRM BUSINESS OS",
    domain: "skypka24.com",
    route: "/staff",
    status: "production",
    writable: false,
    critical: true,
    note: "Действующая CRM. Модуль студии сюда не встроен, пока нет отдельного развёртывания.",
  },
  {
    id: "studio-ii",
    name: "AI STUDIO /ii",
    domain: "skypka24.com",
    route: "/ii",
    status: "production",
    writable: false,
    critical: true,
    note: "Живая студия. Не заменяется этой веткой.",
  },
  {
    id: "studio-relise",
    name: "AI STUDIO /reliseii",
    domain: "skypka24.com",
    route: "/reliseii",
    status: "production",
    writable: false,
    critical: true,
    note: "Живой чат студии. Голосовой класс Атома остаётся в сборке Poehali.",
  },
];

export function findProject(projectId) {
  return projects.find((project) => project.id === projectId) ?? null;
}
