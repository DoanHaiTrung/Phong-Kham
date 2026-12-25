FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/PhongKham-Gateway/PhongKham-Gateway/PhongKham-Gateway.csproj backend/PhongKham-Gateway/PhongKham-Gateway/
RUN dotnet restore backend/PhongKham-Gateway/PhongKham-Gateway/PhongKham-Gateway.csproj
COPY backend/PhongKham-Gateway/PhongKham-Gateway/ backend/PhongKham-Gateway/PhongKham-Gateway/
RUN dotnet publish backend/PhongKham-Gateway/PhongKham-Gateway/PhongKham-Gateway.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham-Gateway.dll"]
