FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/Gateway/Gateway/Gateway.csproj backend/Gateway/Gateway/
RUN dotnet restore backend/Gateway/Gateway/Gateway.csproj
COPY backend/Gateway/Gateway/ backend/Gateway/Gateway/
RUN dotnet publish backend/Gateway/Gateway/Gateway.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "Gateway.dll"]
