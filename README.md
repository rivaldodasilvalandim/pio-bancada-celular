# Pio-Bancada Celular 📱

Sistema completo e gratuito para **assistência técnica de celulares**, criado por **Rivaldo Landim**. É um programa separado, com a mesma base do Pio-Bancada e dados próprios.

## Baixar

Na página **Releases** deste repositório, baixe a versão mais recente:

- **Windows:** `Pio-Bancada-Celular-Windows.zip` — extraia e execute o instalador.
- **Android:** `Pio-Bancada-Celular.apk` — aplicativo offline, separado do Pio-Bancada de PC.
- **Servidor/local:** `Pio-Bancada-Celular-servidor.zip` — para rodar com Node.js.

> O instalador Windows ainda não tem assinatura digital paga, então o SmartScreen pode mostrar um aviso. Confira se o download veio deste repositório e use **Mais informações → Executar assim mesmo**. O APK é instalado fora da Play Store; o Android pode pedir permissão para instalar aplicativos desta fonte.

## Imagens

![Pio-Bancada Celular detalhado claro](docs/screenshots/celular-detalhada-principal-claro.png)

![Pio-Bancada Celular detalhado escuro](docs/screenshots/celular-detalhada-principal-escuro.png)

![Checklist do celular claro](docs/screenshots/celular-detalhada-os-claro.png)

![Dados do aparelho escuro](docs/screenshots/celular-detalhada-os-escuro.png)

### Capturas simples

| Painel claro | Ordem de serviço escura |
|---|---|
| ![Painel claro](docs/screenshots/celular-pc-claro.png) | ![OS escura](docs/screenshots/celular-pc-os-escuro.png) |

| Celular claro | Celular escuro |
|---|---|
| ![Home clara](docs/screenshots/celular-home-claro.png) | ![OS escura no celular](docs/screenshots/celular-os-escuro.png) |

## O que tem

Painel, ordens de serviço, clientes, serviços, estoque, vendas, financeiro, relatórios, agenda, lembretes, portal do cliente com Pix, orçamento, assinatura, etiqueta QR, impressão A4 e cupom 80 mm, temas claro/escuro, IA opcional com a chave do próprio usuário, backup e demonstração apagável.

## Específico desta edição

- IMEI 1 e IMEI 2, número de série e estado na entrada.
- Senha/padrão de desbloqueio opcional e mascarado.
- Conta Google/iCloud vinculada, sem pedir a senha da conta.
- Operadora, chip entregue, cartão de memória e saúde da bateria.
- Checklist de tela, touch, câmeras, microfone, alto-falante, auricular, conector de carga, bateria, biometria, Face ID, sensores, Wi-Fi, rede móvel, botões e vibração.
- Serviços, estoque, demonstração e termos de garantia próprios para celulares.

## Primeiro uso

Na primeira abertura, crie a senha do administrador. A demonstração fictícia entra marcada e pode ser excluída em **Configurações**, sem apagar dados reais. Personalize nome e logo em **Configurações → Emitente**.

## Rodar local/servidor

Requer Node.js 22 ou mais novo.

```bash
node server.js
```

Abre em `http://localhost:3211`. Variáveis opcionais: `PORT` e `DATA_DIR`.

## Backup

Use o backup dentro do sistema e guarde uma cópia fora do computador/servidor. Antes de atualizar, faça backup e confirme que consegue abrir o arquivo exportado.

## Segurança

Nenhuma chave vem embutida. IA, Mercado Pago, e-mail e sincronização só funcionam se você configurar as suas credenciais dentro do sistema. A senha/padrão de desbloqueio é opcional, fica mascarado, não imprime, não vai ao portal nem ao backup exportado. Nunca peça a senha da conta Google/iCloud do cliente.

## Licença

MIT — veja [LICENSE](LICENSE). **Pio-Bancada Celular**, criado por **Rivaldo Landim**. 💙
