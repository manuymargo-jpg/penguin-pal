# penguin-pal

Мод для Claude Code: маленький плюшевий пінгвін вискакує в правому нижньому кутку, коли Claude закінчив відповідь. Він махає крилом, каже «Готово!» і ховається через 5 секунд або одразу після натискання. Поки Claude ще працює, пінгвін не з'являється.

## Встановлення

У застосунку Claude для комп'ютера: **+** біля поля вводу → **Plugins** → **Add marketplace** → `manuymargo-jpg/penguin-pal` → **Add plugin**.

У сесії Claude Code в терміналі:

```
/plugin install penguin-pal --marketplace manuymargo-jpg/penguin-pal
```

Або з командного рядка:

```bash
claude plugin install penguin-pal --marketplace manuymargo-jpg/penguin-pal
```

## Команди

| Команда | Що робить |
| --- | --- |
| `/penguin` | показує пінгвіна зараз |
| `/penguin sound` | вимикає або вмикає звук |
| `/penguin off` | вимикає пінгвіна |
| `/penguin on` | вмикає пінгвіна знову |

## Де його видно

- Застосунок для комп'ютера, вкладка Code: у кутку над полем вводу.
- Телефон і VS Code: рядком над полем вводу, з кнопкою «Сховати».
- Термінал: пінгвіна не видно.
