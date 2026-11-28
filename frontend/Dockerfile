# 1) Compila o Angular
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Scripts de instalação continuam bloqueados (mesma política do desenvolvimento).
RUN npm ci --ignore-scripts
COPY . .
RUN npx ng build

# 2) Serve os arquivos estáticos e repassa /api para a API (mesma origem: sem CORS, cookie funciona)
FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend-angular/browser /usr/share/nginx/html
EXPOSE 8080
