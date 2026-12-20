# Meu Site — projeto inicial

Este projeto demonstra um fluxo de consentimento explícito para compartilhar localização e tela com um painel administrativo.

## Importante antes de publicar

Este é um **projeto inicial**, não um serviço pronto para produção. Ele não inclui banco de dados persistente, TURN para WebRTC, limitação de tentativas de login, proteção CSRF, monitoramento operacional nem armazenamento durável. Não use para coletar dados reais até um desenvolvedor revisar e endurecer a segurança.

A transmissão de tela depende de HTTPS e de suporte do navegador. O visitante precisa clicar no botão, escolher a tela/janela e pode parar quando quiser. A localização só é enviada após a permissão do navegador.

## Rodar para testar

1. Instale Node.js 20 ou superior.
2. Copie `.env.example` para `.env`.
3. Defina `ADMIN_PASSWORD`, `SESSION_SECRET` e `ADMIN_SOCKET_TOKEN` no ambiente. Use valores longos e aleatórios para os dois segredos.
4. Instale dependências: `npm install`.
5. Inicie: `npm start`.
6. Abra `http://localhost:3000`.

Para o painel, abra `/admin.html`.

## Publicação

Publique em um serviço que suporte Node.js, HTTPS e WebSockets. Configure as variáveis de ambiente no painel do provedor. Para transmissão confiável entre redes diferentes, configure também um servidor TURN. Nunca publique o arquivo `.env` nem compartilhe a senha de administrador.

## Limitações conhecidas desta versão

- Os visitantes e suas localizações ficam apenas em memória e somem quando desconectam ou o servidor reinicia.
- A sinalização WebRTC é uma implementação inicial e precisa ser testada em diferentes navegadores e redes. Para conexões entre redes restritivas, configure um servidor TURN.
- O login usa armazenamento de sessão padrão em memória; em produção, use armazenamento de sessão apropriado e proteções adicionais.
- O painel deve ser acessível apenas ao administrador. Não compartilhe credenciais.
