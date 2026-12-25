FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/PhongKham-LeTan/PhongKham-LeTan/PhongKham-LeTan.csproj backend/PhongKham-LeTan/PhongKham-LeTan/
RUN dotnet restore backend/PhongKham-LeTan/PhongKham-LeTan/PhongKham-LeTan.csproj
COPY backend/PhongKham-LeTan/PhongKham-LeTan/ backend/PhongKham-LeTan/PhongKham-LeTan/
RUN dotnet publish backend/PhongKham-LeTan/PhongKham-LeTan/PhongKham-LeTan.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.LeTan.dll"]
