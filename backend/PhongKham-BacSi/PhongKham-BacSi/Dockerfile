FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/PhongKham-BacSi/PhongKham-BacSi/PhongKham-BacSi.csproj backend/PhongKham-BacSi/PhongKham-BacSi/
RUN dotnet restore backend/PhongKham-BacSi/PhongKham-BacSi/PhongKham-BacSi.csproj
COPY backend/PhongKham-BacSi/PhongKham-BacSi/ backend/PhongKham-BacSi/PhongKham-BacSi/
RUN dotnet publish backend/PhongKham-BacSi/PhongKham-BacSi/PhongKham-BacSi.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.BacSi.dll"]
